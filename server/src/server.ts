import { getEnv } from './config/env';
import { connectDb, disconnectDb } from './config/db';
import { createApp } from './app';

async function bootstrap(): Promise<void> {
  const env = getEnv();
  await connectDb(env.MONGODB_URI);
  console.log('[server] Connected to MongoDB');

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[server] Listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[server] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err: unknown) => {
  console.error('[server] Fatal startup error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
