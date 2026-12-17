import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';

let server;
let shuttingDown = false;

async function start() {
  await connectDatabase();
  server = app.listen(env.PORT);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  logger.info({ port: env.PORT }, 'FlowGate API listening');
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down');
  if (server) await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
}

process.once('SIGINT', () => shutdown('SIGINT').then(() => process.exit(0)));
process.once('SIGTERM', () => shutdown('SIGTERM').then(() => process.exit(0)));
start().catch((err) => {
  logger.fatal({ name: err.name, code: err.code }, err.message || 'Failed to start FlowGate API');
  void disconnectDatabase().catch(() => {});
  process.exitCode = 1;
});
