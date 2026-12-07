import { describe, it, expect, beforeAll } from 'vitest';
import SwaggerParser from '@apidevtools/swagger-parser';
import request from 'supertest';
import { resolveOpenApiPath } from '../src/docs/swagger';
import { countWords } from '../src/utils/wordCount';
import { createApp } from '../src/app';
import { resetEnvCacheForTests } from '../src/config/env';

describe('OpenAPI specification & Swagger UI', () => {
  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/text_analyzer_test';
    process.env.JWT_SECRET = 'test-jwt-secret-that-is-over-32-characters-long';
    process.env.GEMINI_API_KEY = 'test-gemini-api-key';
    resetEnvCacheForTests();
  });

  it('validates openapi.yaml against OpenAPI 3.0 schema', async () => {
    const filePath = resolveOpenApiPath();
    const api = await SwaggerParser.validate(filePath);
    expect(api.openapi).toBe('3.0.3');
    expect(api.paths).toHaveProperty('/api/health');
    expect(api.paths).toHaveProperty('/api/auth/signup');
    expect(api.paths).toHaveProperty('/api/auth/login');
    expect(api.paths).toHaveProperty('/api/auth/logout');
    expect(api.paths).toHaveProperty('/api/auth/me');
    expect(api.paths).toHaveProperty('/api/analyses');
    expect(api.paths).toHaveProperty('/api/analyses/{id}');
  });

  it('has 10 valid 150-250 word example texts in AnalysisCreateRequest', async () => {
    const filePath = resolveOpenApiPath();
    const api = (await SwaggerParser.dereference(filePath)) as {
      components: {
        schemas: {
          AnalysisCreateRequest: {
            properties: {
              texts: {
                example: string[];
              };
            };
          };
        };
      };
    };

    const exampleTexts = api.components.schemas.AnalysisCreateRequest.properties.texts.example;
    expect(exampleTexts).toHaveLength(10);
    for (const item of exampleTexts) {
      const wc = countWords(item);
      expect(wc).toBeGreaterThanOrEqual(150);
      expect(wc).toBeLessThanOrEqual(250);
    }
  });

  it('serves /api-docs.json and /api-docs', async () => {
    const app = createApp();
    const jsonRes = await request(app).get('/api-docs.json');
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.openapi).toBe('3.0.3');

    const htmlRes = await request(app).get('/api-docs/');
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.text).toContain('Lexicon API Docs');
    expect(htmlRes.text).toContain('swagger-ui');
  });
});
