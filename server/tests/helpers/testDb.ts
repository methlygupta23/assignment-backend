import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { resetEnvCacheForTests } from '../../src/config/env';

let mongoServer: MongoMemoryServer | null = null;

export async function startTestDb(): Promise<string> {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();

  process.env.NODE_ENV = 'test';
  process.env.PORT = '4000';
  process.env.MONGODB_URI = uri;
  process.env.JWT_SECRET = 'integration-test-jwt-secret-key-at-least-32-chars';
  process.env.JWT_EXPIRES_IN = '24h';
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  process.env.GEMINI_API_KEY = 'test-gemini-api-key';
  process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
  resetEnvCacheForTests();

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  return uri;
}

export async function clearTestDb(): Promise<void> {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

export async function stopTestDb(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}
