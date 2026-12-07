import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { User, type IUser } from '../models/User';
import { getEnv } from '../config/env';
import { ApiError } from '../utils/ApiError';
import type { LoginInput, SignupInput } from '../schemas/auth.schema';

const BCRYPT_ROUNDS = 12;
// Precomputed cost-12 bcrypt hash used to keep unknown-email login timing consistent.
const DUMMY_PASSWORD_HASH =
  '$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

function serializeUser(user: IUser): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString()
  };
}

function signToken(user: IUser): string {
  const env = getEnv();
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    subject: user._id.toString()
  };
  return jwt.sign({ email: user.email }, env.JWT_SECRET, options);
}

export async function signup(input: SignupInput): Promise<AuthResult> {
  const existing = await User.findOne({ email: input.email }).lean();
  if (existing) {
    throw ApiError.conflict('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash
  });

  const token = signToken(user);
  return {
    token,
    user: serializeUser(user)
  };
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await User.findOne({ email: input.email }).select('+passwordHash');
  const targetHash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
  const isMatch = await bcrypt.compare(input.password, targetHash);

  if (!user || !isMatch) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const token = signToken(user);
  return {
    token,
    user: serializeUser(user)
  };
}

export async function getMe(userId: string): Promise<PublicUser> {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.unauthorized('User session is no longer valid');
  }
  return serializeUser(user);
}
