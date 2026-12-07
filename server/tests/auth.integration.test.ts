import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/testDb';

describe('Auth & Health integration', () => {
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    await startTestDb();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('returns root discovery and healthy /api/health', async () => {
    const rootRes = await request(app).get('/');
    expect(rootRes.status).toBe(200);
    expect(rootRes.body.docs).toBe('/api-docs');

    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body).toEqual({ status: 'ok', db: 'up' });
  });

  it('signs up a user, normalizes email, and avoids exposing passwordHash', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Ada Lovelace',
      email: '  ADA@Example.COM ',
      password: 'Password123'
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({
      name: 'Ada Lovelace',
      email: 'ada@example.com'
    });
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('returns 409 on duplicate email signup', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Ada',
      email: 'ada@example.com',
      password: 'Password123'
    });

    const dup = await request(app).post('/api/auth/signup').send({
      name: 'Ada Two',
      email: 'ada@example.com',
      password: 'Password123'
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
  });

  it('logs in with valid credentials and returns identical 401 for unknown email or wrong password', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Grace Hopper',
      email: 'grace@example.com',
      password: 'Password123'
    });

    const ok = await request(app).post('/api/auth/login').send({
      email: 'grace@example.com',
      password: 'Password123'
    });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTypeOf('string');

    const wrongPassword = await request(app).post('/api/auth/login').send({
      email: 'grace@example.com',
      password: 'WrongPassword1'
    });
    const unknownEmail = await request(app).post('/api/auth/login').send({
      email: 'missing@example.com',
      password: 'Password123'
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe('Invalid email or password');
    expect(unknownEmail.body.error.message).toBe('Invalid email or password');
  });

  it('rejects NoSQL operator injection payloads with 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: { $ne: null },
        password: { $gt: '' }
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('protects /api/auth/me and /api/auth/logout with JWT bearer auth', async () => {
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const badToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not.a.real.token');
    expect(badToken.status).toBe(401);

    const signup = await request(app).post('/api/auth/signup').send({
      name: 'Alan Turing',
      email: 'alan@example.com',
      password: 'Password123'
    });
    const token = signup.body.token as string;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('alan@example.com');

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(204);
  });
});
