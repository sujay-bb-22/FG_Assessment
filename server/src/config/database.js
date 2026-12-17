import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

export async function connectDatabase({ serverSelectionTimeoutMS = 10_000 } = {}) {
  mongoose.set('strictQuery', true);
  mongoose.connection.on('connected', () => logger.info('MongoDB connected'));
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('error', (error) => {
    logger.error({ name: error.name, code: error.code }, 'MongoDB connection error');
  });
  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS });
  } catch (error) {
    // Do not log the driver message: it can contain a credential-bearing URI.
    logger.error({ name: error.name, code: error.code }, 'MongoDB connection failed');
    throw new Error('Unable to connect to MongoDB. Check MONGODB_URI and database availability.', { cause: error });
  }
  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
