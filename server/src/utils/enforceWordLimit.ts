import { ApiError } from './ApiError';
import { countWords, normalizeWhitespace } from './wordCount';

export interface EnforceWordLimitOptions {
  maxWords?: number;
  retryRewrite?: (overLimitText: string) => Promise<string>;
}

export interface EnforceWordLimitResult {
  text: string;
  wordCount: number;
  retried: boolean;
  truncated: boolean;
}

export function stripMarkdownArtifacts(raw: string): string {
  const lines = raw.split(/\r?\n/).map((line) =>
    line
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s*>\s?/, '')
      .replace(/^\s*[-*•+]\s+/, '')
      .replace(/^\s*\d+[.)]\s+/, '')
  );

  const cleaned = lines
    .join(' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, ''))
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|\s)\*([^*]+)\*(?=\s|[.,!?;:]|$)/g, '$1$2')
    .replace(/(^|\s)_([^_]+)_(?=\s|[.,!?;:]|$)/g, '$1$2')
    .replace(/[*_`~]/g, '');

  return normalizeWhitespace(cleaned);
}

export function hardTruncateToWordLimit(text: string, maxWords = 100): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) {
    return words.join(' ');
  }

  const candidateWords = words.slice(0, maxWords);
  const candidate = candidateWords.join(' ');
  const minSentenceWords = Math.ceil(maxWords * 0.6);

  const sentenceMatches = [...candidate.matchAll(/[.!?](?=\s|$)/g)];
  for (let i = sentenceMatches.length - 1; i >= 0; i -= 1) {
    const matchIndex = sentenceMatches[i].index;
    if (matchIndex === undefined) {
      continue;
    }
    const upToSentence = candidate.slice(0, matchIndex + 1).trim();
    if (countWords(upToSentence) >= minSentenceWords) {
      return upToSentence;
    }
  }

  const lastIndex = candidateWords.length - 1;
  candidateWords[lastIndex] = candidateWords[lastIndex].replace(/[,:;—-]+$/, '');
  return `${candidateWords.join(' ')}…`;
}

export async function enforceWordLimit(
  rawText: string,
  options: EnforceWordLimitOptions = {}
): Promise<EnforceWordLimitResult> {
  const maxWords = options.maxWords ?? 100;
  const cleaned = stripMarkdownArtifacts(rawText);

  if (!cleaned) {
    throw ApiError.badGateway('AI provider returned an empty analysis');
  }

  const initialCount = countWords(cleaned);
  if (initialCount <= maxWords) {
    return {
      text: cleaned,
      wordCount: initialCount,
      retried: false,
      truncated: false
    };
  }

  let candidate = cleaned;
  let retried = false;

  if (options.retryRewrite) {
    retried = true;
    const rewrittenRaw = await options.retryRewrite(cleaned);
    const rewrittenClean = stripMarkdownArtifacts(rewrittenRaw);
    if (rewrittenClean) {
      const rewrittenCount = countWords(rewrittenClean);
      if (rewrittenCount <= maxWords) {
        return {
          text: rewrittenClean,
          wordCount: rewrittenCount,
          retried: true,
          truncated: false
        };
      }
      candidate = rewrittenClean;
    }
  }

  const truncatedText = hardTruncateToWordLimit(candidate, maxWords);
  return {
    text: truncatedText,
    wordCount: countWords(truncatedText),
    retried,
    truncated: true
  };
}
