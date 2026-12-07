import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { setAiProvider } from '../src/services/analysis.service';
import type { AiProvider } from '../src/services/ai/aiProvider';
import { countWords } from '../src/utils/wordCount';
import { ApiError } from '../src/utils/ApiError';
import { Submission } from '../src/models/Submission';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/testDb';

function makeText(wordCount: number, tag = 'sample'): string {
  return Array.from({ length: wordCount }, (_, i) => `${tag}${i + 1}`).join(' ');
}

function makeValidTenTexts(seed = 'topic'): string[] {
  return Array.from({ length: 10 }, (_, idx) => makeText(170, `${seed}p${idx + 1}w`));
}

async function createUserAndToken(
  app: ReturnType<typeof createApp>,
  email: string
): Promise<string> {
  const res = await request(app).post('/api/auth/signup').send({
    name: email.split('@')[0],
    email,
    password: 'Password123'
  });
  return res.body.token as string;
}

describe('Analyses integration', () => {
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    await startTestDb();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDb();
    setAiProvider(null);
  });

  afterAll(async () => {
    setAiProvider(null);
    await stopTestDb();
  });

  it('requires authentication on all /api/analyses endpoints', async () => {
    const postRes = await request(app).post('/api/analyses').send({ texts: makeValidTenTexts() });
    const listRes = await request(app).get('/api/analyses');
    const getRes = await request(app).get('/api/analyses/675f1a2b3c4d5e6f7a8b9c0d');

    expect(postRes.status).toBe(401);
    expect(listRes.status).toBe(401);
    expect(getRes.status).toBe(401);
  });

  it('rejects 9 texts, 11 texts, out-of-range word counts, and non-string items', async () => {
    const token = await createUserAndToken(app, 'validator@example.com');

    const res9 = await request(app)
      .post('/api/analyses')
      .set('Authorization', `Bearer ${token}`)
      .send({ texts: makeValidTenTexts().slice(0, 9) });
    expect(res9.status).toBe(400);

    const res11 = await request(app)
      .post('/api/analyses')
      .set('Authorization', `Bearer ${token}`)
      .send({ texts: [...makeValidTenTexts(), makeText(170, 'extra')] });
    expect(res11.status).toBe(400);

    const tooShort = makeValidTenTexts();
    tooShort[3] = makeText(149, 'short');
    const res149 = await request(app)
      .post('/api/analyses')
      .set('Authorization', `Bearer ${token}`)
      .send({ texts: tooShort });
    expect(res149.status).toBe(400);
    expect(res149.body.error.details[0]).toMatchObject({
      path: 'texts.3',
      index: 3
    });

    const tooLong = makeValidTenTexts();
    tooLong[0] = makeText(251, 'long');
    const res251 = await request(app)
      .post('/api/analyses')
      .set('Authorization', `Bearer ${token}`)
      .send({ texts: tooLong });
    expect(res251.status).toBe(400);

    const nonString = [...makeValidTenTexts().slice(0, 9), 12345];
    const resNonString = await request(app)
      .post('/api/analyses')
      .set('Authorization', `Bearer ${token}`)
      .send({ texts: nonString });
    expect(resNonString.status).toBe(400);
  });

  it('caps mocked 300-word AI output to <=100 words, saves 10 texts, and caches identical repeats', async () => {
    const analyzeMock = vi.fn().mockResolvedValue({
      text: makeText(300, 'verbose'),
      model: 'mock-gemini-flash'
    });
    const rewriteMock = vi.fn().mockResolvedValue({
      text: makeText(140, 'stilltoolong'),
      model: 'mock-gemini-flash'
    });
    const provider: AiProvider = {
      model: 'mock-gemini-flash',
      analyzeTexts: analyzeMock,
      rewriteConcise: rewriteMock
    };
    setAiProvider(provider);

    const token = await createUserAndToken(app, 'creator@example.com');
    const payloadTexts = makeValidTenTexts('alpha');

    const createRes = await request(app)
      .post('/api/analyses')
      .set('Authorization', `Bearer ${token}`)
      .send({ texts: payloadTexts });

    expect(createRes.status).toBe(201);
    expect(createRes.body.cached).toBe(false);
    expect(createRes.body.wordCount).toBeLessThanOrEqual(100);
    expect(countWords(createRes.body.analysis)).toBeLessThanOrEqual(100);
    expect(createRes.body.texts).toHaveLength(10);
    expect(analyzeMock).toHaveBeenCalledTimes(1);
    expect(rewriteMock).toHaveBeenCalledTimes(1);

    // Identical submission triggers cache hit without calling AI again
    const cachedRes = await request(app)
      .post('/api/analyses')
      .set('Authorization', `Bearer ${token}`)
      .send({ texts: payloadTexts });

    expect(cachedRes.status).toBe(200);
    expect(cachedRes.body.cached).toBe(true);
    expect(cachedRes.body.id).toBe(createRes.body.id);
    expect(analyzeMock).toHaveBeenCalledTimes(1);
  });

  it('enforces strict ownership by returning 404 for another user’s analysis', async () => {
    const provider: AiProvider = {
      model: 'mock-gemini-flash',
      analyzeTexts: vi.fn().mockResolvedValue({
        text: 'Clear themes of resilience and calm editorial tone across all passages.',
        model: 'mock-gemini-flash'
      }),
      rewriteConcise: vi.fn()
    };
    setAiProvider(provider);

    const tokenA = await createUserAndToken(app, 'usera@example.com');
    const tokenB = await createUserAndToken(app, 'userb@example.com');

    const created = await request(app)
      .post('/api/analyses')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ texts: makeValidTenTexts('owner') });

    expect(created.status).toBe(201);

    const ownerRead = await request(app)
      .get(`/api/analyses/${created.body.id as string}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ownerRead.status).toBe(200);
    expect(ownerRead.body.texts).toHaveLength(10);

    const crossUserRead = await request(app)
      .get(`/api/analyses/${created.body.id as string}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(crossUserRead.status).toBe(404);
  });

  it('paginates analyses newest-first', async () => {
    const provider: AiProvider = {
      model: 'mock-gemini-flash',
      analyzeTexts: vi.fn().mockImplementation(async (texts: string[]) => ({
        text: `Summary for ${texts[0].slice(0, 12)} covering themes, tone, and takeaways.`,
        model: 'mock-gemini-flash'
      })),
      rewriteConcise: vi.fn()
    };
    setAiProvider(provider);

    const token = await createUserAndToken(app, 'pager@example.com');

    for (let i = 1; i <= 3; i += 1) {
      const res = await request(app)
        .post('/api/analyses')
        .set('Authorization', `Bearer ${token}`)
        .send({ texts: makeValidTenTexts(`batch${i}`) });
      expect(res.status).toBe(201);
    }

    const page1 = await request(app)
      .get('/api/analyses?page=1&limit=2')
      .set('Authorization', `Bearer ${token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.total).toBe(3);
    expect(page1.body.totalPages).toBe(2);
    expect(page1.body.items[0].analysis).toContain('batch3');

    const page2 = await request(app)
      .get('/api/analyses?page=2&limit=2')
      .set('Authorization', `Bearer ${token}`);
    expect(page2.status).toBe(200);
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.items[0].analysis).toContain('batch1');
  });

  it('does not persist a submission when AI provider fails or times out', async () => {
    const provider: AiProvider = {
      model: 'mock-gemini-flash',
      analyzeTexts: vi
        .fn()
        .mockRejectedValueOnce(ApiError.gatewayTimeout('AI timed out'))
        .mockRejectedValueOnce(ApiError.serviceUnavailable('Quota exceeded')),
      rewriteConcise: vi.fn()
    };
    setAiProvider(provider);

    const token = await createUserAndToken(app, 'failure@example.com');

    const timeoutRes = await request(app)
      .post('/api/analyses')
      .set('Authorization', `Bearer ${token}`)
      .send({ texts: makeValidTenTexts('fail1') });
    expect(timeoutRes.status).toBe(504);

    const quotaRes = await request(app)
      .post('/api/analyses')
      .set('Authorization', `Bearer ${token}`)
      .send({ texts: makeValidTenTexts('fail2') });
    expect(quotaRes.status).toBe(503);

    const count = await Submission.countDocuments({});
    expect(count).toBe(0);
  });
});
