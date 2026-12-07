import type { Request, Response } from 'express';
import * as analysisService from '../services/analysis.service';
import type { CreateAnalysisBody } from '../schemas/analysis.schema';
import { ApiError } from '../utils/ApiError';

export async function handleCreateAnalysis(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { texts } = req.body as CreateAnalysisBody;
  const result = await analysisService.createAnalysis(req.user.id, texts);
  res.status(result.cached ? 200 : 201).json(result);
}

export async function handleListAnalyses(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw ApiError.unauthorized('Authentication required');
  }
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 10);
  const result = await analysisService.listAnalyses(req.user.id, page, limit);
  res.status(200).json(result);
}

export async function handleGetAnalysisById(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw ApiError.unauthorized('Authentication required');
  }
  const id = req.params.id;
  const result = await analysisService.getAnalysisById(req.user.id, id);
  res.status(200).json(result);
}
