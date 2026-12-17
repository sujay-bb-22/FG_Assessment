
import mongoose from 'mongoose';
import dns from 'node:dns';
import { env } from './env.js';
import { logger } from './logger.js';

// Configure DNS before Mongoose performs MongoDB Atlas SRV lookups.
// These are the DNS servers verified on your current network.
dns.setServers(['49.205.171.194', '49.207.34.210']);

export async function connectDatabase({
  serverSelectionTimeoutMS = 10_000,
} = {}) {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('connected', () => {
    logger.info('MongoDB connected');
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });

  mongoose.connection.on('error', (error) => {
    logger.error(
      { name: error.name, code: error.code },
      'MongoDB connection error'
    );
  });

  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS,
    });

    logger.info(
      { database: mongoose.connection.name },
      'MongoDB connection established'
    );
  } catch (error) {
    // Never expose credentials or the connection URI in logs.
    logger.error(
      { name: error.name, code: error.code },
      'MongoDB connection failed'
    );

    throw new Error(
      'Unable to connect to MongoDB. Check MONGODB_URI and database availability.',
      { cause: error }
    );
  }

  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
