import type { Request, Response } from 'express';
import * as authService from '../services/auth.service';
import type { LoginInput, SignupInput } from '../schemas/auth.schema';
import { ApiError } from '../utils/ApiError';

export async function handleSignup(req: Request, res: Response): Promise<void> {
  const body = req.body as SignupInput;
  const result = await authService.signup(body);
  res.status(201).json(result);
}

export async function handleLogin(req: Request, res: Response): Promise<void> {
  const body = req.body as LoginInput;
  const result = await authService.login(body);
  res.status(200).json(result);
}

export async function handleLogout(_req: Request, res: Response): Promise<void> {
  res.status(204).send();
}

export async function handleMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw ApiError.unauthorized('Authentication required');
  }
  const user = await authService.getMe(req.user.id);
  res.status(200).json({ user });
}
