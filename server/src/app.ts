import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import { getEnv } from './config/env';
import healthRoutes from './routes/health.routes';
import authRoutes from './routes/auth.routes';
import analysesRoutes from './routes/analyses.routes';
import { mountSwaggerDocs } from './docs/swagger';
import { createApiLimiter } from './middleware/rateLimit';
import { notFoundHandler } from './middleware/notFound';
import { errorHandler } from './middleware/errorHandler';

export function createApp(): Express {
  const env = getEnv();
  const app = express();

  app.set('trust proxy', 1);

  const allowedOrigins = env.CLIENT_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '100kb' }));

  if (env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
  } else if (env.NODE_ENV === 'production') {
    app.use(morgan('combined'));
  }

  app.get('/', (_req, res) => {
    res.json({
      name: 'Lexicon Text Analyzer API',
      docs: '/api-docs',
      health: '/api/health'
    });
  });

  mountSwaggerDocs(app);

  app.use('/api', createApiLimiter());
  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/analyses', analysesRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
