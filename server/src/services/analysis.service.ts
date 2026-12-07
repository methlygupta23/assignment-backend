import mongoose from 'mongoose';
import { Submission, type ISubmission } from '../models/Submission';
import { SubmissionText, type ISubmissionText } from '../models/SubmissionText';
import { countWords, normalizeWhitespace } from '../utils/wordCount';
import { enforceWordLimit } from '../utils/enforceWordLimit';
import { computeSubmissionHash } from '../utils/hash';
import { ApiError } from '../utils/ApiError';
import type { AiProvider } from './ai/aiProvider';
import { GeminiProvider } from './ai/geminiProvider';

const AI_TIMEOUT_MS = 45_000;

export interface AnalysisTextDto {
  position: number;
  content: string;
  wordCount: number;
}

export interface AnalysisDetailDto {
  id: string;
  analysis: string;
  wordCount: number;
  model: string;
  cached: boolean;
  createdAt: string;
  texts: AnalysisTextDto[];
}

export interface AnalysisSummaryDto {
  id: string;
  analysis: string;
  wordCount: number;
  model: string;
  textCount: number;
  createdAt: string;
}

export interface PaginatedAnalysesDto {
  items: AnalysisSummaryDto[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

let aiProviderOverride: AiProvider | null = null;

export function setAiProvider(provider: AiProvider | null): void {
  aiProviderOverride = provider;
}

function getAiProvider(): AiProvider {
  return aiProviderOverride ?? new GeminiProvider();
}

function isUnsupportedTransactionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const code = (err as { code?: unknown }).code;
  const message = err instanceof Error ? err.message : String(err);
  return (
    code === 20 ||
    /Transaction numbers are only allowed on a replica set member or mongos/i.test(message) ||
    /does not support transactions/i.test(message)
  );
}

async function persistSubmissionWithTexts(
  userId: string,
  analysis: string,
  analysisWordCount: number,
  model: string,
  contentHash: string,
  preparedTexts: AnalysisTextDto[]
): Promise<ISubmission> {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const session = await mongoose.startSession();
  let createdSubmission: ISubmission | null = null;

  try {
    await session.withTransaction(async () => {
      const [submission] = await Submission.create(
        [
          {
            userId: userObjectId,
            analysis,
            analysisWordCount,
            model,
            contentHash
          }
        ],
        { session }
      );

      await SubmissionText.insertMany(
        preparedTexts.map((t) => ({
          submissionId: submission._id,
          position: t.position,
          content: t.content,
          wordCount: t.wordCount
        })),
        { session }
      );

      createdSubmission = submission;
    });

    if (!createdSubmission) {
      throw new Error('Transaction completed without creating submission');
    }
    return createdSubmission;
  } catch (err) {
    if (!isUnsupportedTransactionError(err)) {
      throw err;
    }

    // Fallback for standalone MongoDB instances (e.g. local non-replica-set or memory server)
    const submission = await Submission.create({
      userId: userObjectId,
      analysis,
      analysisWordCount,
      model,
      contentHash
    });

    try {
      await SubmissionText.insertMany(
        preparedTexts.map((t) => ({
          submissionId: submission._id,
          position: t.position,
          content: t.content,
          wordCount: t.wordCount
        }))
      );
      return submission;
    } catch (insertErr) {
      await Submission.deleteOne({ _id: submission._id }).catch(() => undefined);
      throw insertErr;
    }
  } finally {
    await session.endSession();
  }
}

function serializeDetail(
  submission: ISubmission,
  texts: Pick<ISubmissionText, 'position' | 'content' | 'wordCount'>[],
  cached: boolean
): AnalysisDetailDto {
  return {
    id: submission._id.toString(),
    analysis: submission.analysis,
    wordCount: submission.analysisWordCount,
    model: submission.model,
    cached,
    createdAt: submission.createdAt.toISOString(),
    texts: texts.map((t) => ({
      position: t.position,
      content: t.content,
      wordCount: t.wordCount
    }))
  };
}

export async function createAnalysis(
  userId: string,
  rawTexts: string[]
): Promise<AnalysisDetailDto> {
  const preparedTexts: AnalysisTextDto[] = rawTexts.map((raw, idx) => {
    const content = normalizeWhitespace(raw);
    return {
      position: idx + 1,
      content,
      wordCount: countWords(content)
    };
  });

  const normalizedList = preparedTexts.map((t) => t.content);
  const contentHash = computeSubmissionHash(userId, normalizedList);

  const existing = await Submission.findOne({
    userId: new mongoose.Types.ObjectId(userId),
    contentHash
  }).sort({ createdAt: -1 });

  if (existing) {
    const existingTexts = await SubmissionText.find({ submissionId: existing._id })
      .sort({ position: 1 })
      .lean();
    return serializeDetail(existing, existingTexts, true);
  }

  const provider = getAiProvider();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  let finalAnalysisText: string;
  let finalWordCount: number;
  let usedModel: string;

  try {
    const initialResult = await provider.analyzeTexts(normalizedList, controller.signal);
    usedModel = initialResult.model;

    const enforced = await enforceWordLimit(initialResult.text, {
      maxWords: 100,
      retryRewrite: async (overLimitText) => {
        const retryResult = await provider.rewriteConcise(overLimitText, controller.signal);
        usedModel = retryResult.model;
        return retryResult.text;
      }
    });

    finalAnalysisText = enforced.text;
    finalWordCount = enforced.wordCount;
  } finally {
    clearTimeout(timer);
  }

  const submission = await persistSubmissionWithTexts(
    userId,
    finalAnalysisText,
    finalWordCount,
    usedModel,
    contentHash,
    preparedTexts
  );

  return serializeDetail(submission, preparedTexts, false);
}

export async function listAnalyses(
  userId: string,
  page: number,
  limit: number
): Promise<PaginatedAnalysesDto> {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    Submission.find({ userId: userObjectId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Submission.countDocuments({ userId: userObjectId })
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    items: rows.map((row) => ({
      id: row._id.toString(),
      analysis: row.analysis,
      wordCount: row.analysisWordCount,
      model: row.model,
      textCount: 10,
      createdAt: row.createdAt.toISOString()
    })),
    page,
    limit,
    total,
    totalPages
  };
}

export async function getAnalysisById(
  userId: string,
  analysisId: string
): Promise<AnalysisDetailDto> {
  const submission = await Submission.findOne({
    _id: new mongoose.Types.ObjectId(analysisId),
    userId: new mongoose.Types.ObjectId(userId)
  });

  if (!submission) {
    throw ApiError.notFound('Analysis not found');
  }

  const texts = await SubmissionText.find({ submissionId: submission._id })
    .sort({ position: 1 })
    .lean();

  return serializeDetail(submission, texts, false);
}
