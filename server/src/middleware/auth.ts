import type { Request, Response, NextFunction } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { getEnv } from '../config/env';
import { ApiError } from '../utils/ApiError';

export interface AuthUser {
  id: string;
  email: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

interface TokenPayload extends JwtPayload {
  sub: string;
  email: string;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(ApiError.unauthorized('Missing or invalid Authorization header'));
    return;
  }

  const token = header.slice(7).trim();
  if (!token) {
    next(ApiError.unauthorized('Missing authentication token'));
    return;
  }

  try {
    const env = getEnv();
    const decoded = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256']
    }) as TokenPayload;

    if (!decoded.sub || typeof decoded.sub !== 'string' || typeof decoded.email !== 'string') {
      next(ApiError.unauthorized('Invalid authentication token payload'));
      return;
    }

    req.user = {
      id: decoded.sub,
      email: decoded.email
    };
    next();
  } catch (err) {
    next(err);
  }
}
