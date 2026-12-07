import { z } from 'zod';
import { countWords, normalizeWhitespace } from '../utils/wordCount';

const MAX_CHARS_PER_TEXT = 3000;
const MIN_WORDS_PER_TEXT = 150;
const MAX_WORDS_PER_TEXT = 250;

export const createAnalysisSchema = z.object({
  body: z.object({
    texts: z
      .array(
        z.string({
          required_error: 'Each text must be a string',
          invalid_type_error: 'Each text must be a string'
        }),
        { required_error: 'texts array is required' }
      )
      .length(10, 'Exactly 10 texts are required')
      .superRefine((texts, ctx) => {
        texts.forEach((raw, idx) => {
          const normalized = normalizeWhitespace(raw);
          if (normalized.length > MAX_CHARS_PER_TEXT) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [idx],
              message: `Text ${idx + 1} exceeds the ${MAX_CHARS_PER_TEXT}-character limit`
            });
            return;
          }

          const words = countWords(normalized);
          if (words < MIN_WORDS_PER_TEXT || words > MAX_WORDS_PER_TEXT) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [idx],
              message: `Text ${idx + 1} has ${words} words; expected ${MIN_WORDS_PER_TEXT}–${MAX_WORDS_PER_TEXT}`
            });
          }
        });
      })
  })
});

export const listAnalysesSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10)
  })
});

export const getAnalysisSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid analysis identifier')
  })
});

export type CreateAnalysisBody = z.infer<typeof createAnalysisSchema>['body'];
