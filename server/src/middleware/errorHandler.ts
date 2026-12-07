import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import mongoose from 'mongoose';
import { ApiError, type ErrorDetail } from '../utils/ApiError';
import { getEnv } from '../config/env';

interface MongoServerErrorLike {
  code?: number;
  keyPattern?: Record<string, unknown>;
}

interface BodyParserErrorLike {
  type?: string;
  status?: number;
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (res.headersSent) {
    return;
  }

  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details && err.details.length > 0 ? { details: err.details } : {})
      }
    });
    return;
  }

  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => {
      const rawPath = issue.path.join('.');
      const path = rawPath.replace(/^(body|query|params)\./, '');
      const textMatch = /^texts\.(\d+)$/.exec(path);
      return {
        path,
        ...(textMatch ? { index: Number(textMatch[1]) } : {}),
        message: issue.message
      };
    });
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details
      }
    });
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details: ErrorDetail[] = Object.values(err.errors).map((e) => ({
      path: e.path,
      message: e.message
    }));
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Database validation failed',
        details
      }
    });
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({
      error: {
        code: 'INVALID_ID',
        message: `Invalid identifier for ${err.path}`
      }
    });
    return;
  }

  const mongoErr = err as MongoServerErrorLike | null;
  if (mongoErr && mongoErr.code === 11000) {
    const field = mongoErr.keyPattern ? Object.keys(mongoErr.keyPattern)[0] : 'resource';
    res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: `A record with that ${field} already exists`
      }
    });
    return;
  }

  if (err instanceof TokenExpiredError) {
    res.status(401).json({
      error: {
        code: 'TOKEN_EXPIRED',
        message: 'Session expired. Please sign in again.'
      }
    });
    return;
  }

  if (err instanceof JsonWebTokenError) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Invalid authentication token'
      }
    });
    return;
  }

  const bodyErr = err as BodyParserErrorLike | null;
  if (bodyErr && bodyErr.type === 'entity.too.large') {
    res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the 100kb limit'
      }
    });
    return;
  }

  if (err instanceof SyntaxError && bodyErr?.status === 400) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body'
      }
    });
    return;
  }

  const env = (() => {
    try {
      return getEnv();
    } catch {
      return { NODE_ENV: process.env.NODE_ENV ?? 'development' };
    }
  })();

  if (env.NODE_ENV !== 'test') {
    console.error('[server] Unhandled error:', err);
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred'
    }
  });
}
