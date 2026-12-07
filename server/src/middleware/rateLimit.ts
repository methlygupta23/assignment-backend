import rateLimit from 'express-rate-limit';
import type { Request } from 'express';

const rateLimitMessage = (message: string) => ({
  error: {
    code: 'RATE_LIMIT_EXCEEDED',
    message
  }
});

export function createAuthLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: rateLimitMessage('Too many authentication attempts. Please try again in 15 minutes.')
  });
}

export function createAnalysisLimiter() {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req: Request) => (req.user?.id ? `user:${req.user.id}` : 'anonymous'),
    message: rateLimitMessage('Analysis hourly limit reached. Please try again shortly.')
  });
}

export function createApiLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: rateLimitMessage('Too many requests. Please slow down and try again shortly.')
  });
}
