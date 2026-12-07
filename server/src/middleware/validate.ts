import type { Request, Response, NextFunction } from 'express';
import type { AnyZodObject } from 'zod';

export function validate(schema: AnyZodObject) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = (await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params
      })) as {
        body?: unknown;
        query?: Record<string, unknown>;
        params?: Record<string, string>;
      };

      if (parsed.body !== undefined) {
        req.body = parsed.body;
      }
      if (parsed.query !== undefined) {
        req.query = parsed.query as Request['query'];
      }
      if (parsed.params !== undefined) {
        req.params = parsed.params as Request['params'];
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
