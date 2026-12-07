import { describe, it, expect } from 'vitest';
import { loadEnv } from '../src/config/env';

describe('loadEnv', () => {
  const validEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'test',
    PORT: '4000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/text_analyzer_test',
    JWT_SECRET: 'a-very-long-secret-key-at-least-32-characters-long',
    JWT_EXPIRES_IN: '24h',
    CLIENT_ORIGIN: 'http://localhost:5173',
    GEMINI_API_KEY: 'test-gemini-key',
    GEMINI_MODEL: 'gemini-3.5-flash-lite'
  };

  it('parses valid environment variables with defaults', () => {
    const parsed = loadEnv(validEnv);
    expect(parsed.PORT).toBe(4000);
    expect(parsed.GEMINI_MODEL).toBe('gemini-3.5-flash-lite');
  });

  it('fails fast when JWT_SECRET is too short', () => {
    expect(() =>
      loadEnv({ ...validEnv, JWT_SECRET: 'too-short' })
    ).toThrow(/JWT_SECRET/);
  });

  it('fails fast when MONGODB_URI is missing', () => {
    const { MONGODB_URI: _omit, ...rest } = validEnv;
    expect(() => loadEnv(rest)).toThrow(/MONGODB_URI/);
  });
});
