import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import swaggerUi from 'swagger-ui-express';
import type { Express, Request, Response, NextFunction } from 'express';

export function resolveOpenApiPath(): string {
  const candidates = [
    path.resolve(__dirname, 'openapi.yaml'),
    path.resolve(process.cwd(), 'src/docs/openapi.yaml'),
    path.resolve(process.cwd(), 'dist/docs/openapi.yaml')
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('Could not locate openapi.yaml specification file');
}

export function loadOpenApiSpec(): Record<string, unknown> {
  const filePath = resolveOpenApiPath();
  const raw = fs.readFileSync(filePath, 'utf8');
  return yaml.load(raw) as Record<string, unknown>;
}

export function mountSwaggerDocs(app: Express): void {
  const spec = loadOpenApiSpec();

  app.get('/api-docs.json', (_req: Request, res: Response) => {
    res.json(spec);
  });

  app.use(
    '/api-docs',
    (_req: Request, res: Response, next: NextFunction) => {
      res.removeHeader('Content-Security-Policy');
      next();
    },
    swaggerUi.serve,
    swaggerUi.setup(spec, {
      customSiteTitle: 'Lexicon API Docs',
      swaggerOptions: {
        persistAuthorization: true
      }
    })
  );
}
