import { Router } from 'express';
import {
  handleLogin,
  handleLogout,
  handleMe,
  handleSignup
} from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createAuthLimiter } from '../middleware/rateLimit';
import { loginSchema, signupSchema } from '../schemas/auth.schema';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
const authLimiter = createAuthLimiter();

router.post('/signup', authLimiter, validate(signupSchema), asyncHandler(handleSignup));
router.post('/login', authLimiter, validate(loginSchema), asyncHandler(handleLogin));
router.post('/logout', requireAuth, asyncHandler(handleLogout));
router.get('/me', requireAuth, asyncHandler(handleMe));

export default router;
