import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { HttpError } from './utils/httpError.js';
import { authRoutes } from './routes/authRoutes.js';
import { endpointRoutes } from './routes/endpointRoutes.js';
import { logRoutes } from './routes/logRoutes.js';
import { analyticsRoutes } from './routes/analyticsRoutes.js';
import { gatewayRoutes } from './routes/gatewayRoutes.js';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use((req, res, next) => {
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
});
app.use(pinoHttp({
  logger,
  genReqId: (req) => req.id,
  serializers: {
    req: (req) => ({ id: req.id, method: req.method, url: req.url?.split('?')[0], remoteAddress: req.remoteAddress }),
    res: (res) => ({ statusCode: res.statusCode }),
  },
}));
const live = (_req, res) => res.json({ status: 'ok' });
const ready = (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    status: connected ? 'ready' : 'not_ready',
    database: connected ? 'connected' : 'disconnected',
  });
};

app.get('/api/v1/health/live', live);
app.get('/api/v1/health/ready', ready);
// Keep the original foundation paths working while clients move to the versioned API.
app.get('/health/live', live);
app.get('/health/ready', ready);

// Preserve raw body bytes for gateway forwarding, then parse other JSON requests.
app.use('/api/v1/gateway/:endpointId', express.raw({ type: () => true, limit: '1mb' }), gatewayRoutes);
app.use(express.json({ limit: '1mb' }));
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/endpoints', endpointRoutes);
app.use('/api/v1/logs', logRoutes);
app.use('/api/v1/analytics', analyticsRoutes);

app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested route was not found', requestId: req.id } });
});

export function errorHandler(err, req, res, _next) {
  const isMalformedJson = err.type === 'entity.parse.failed';
  const isValidationError = err.name === 'ZodError';
  const status = isValidationError ? 400 : Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
  const isHttpError = err instanceof HttpError;
  const code = isMalformedJson ? 'MALFORMED_JSON' : isValidationError ? 'VALIDATION_ERROR' : (status === 500 ? 'INTERNAL_ERROR' : (err.code || 'REQUEST_ERROR'));
  const message = isMalformedJson
    ? 'Request body must contain valid JSON'
    : isValidationError
      ? 'Request validation failed'
      : status === 500
      ? 'An unexpected error occurred'
      : isHttpError
        ? err.message
      : 'The request could not be processed';

  // Avoid logging parser messages or arbitrary error details that may contain user input.
  req.log?.error({ requestId: req.id, name: err.name, code, status }, 'Request failed');
  res.status(status).json({ error: { code, message, requestId: req.id } });
}

app.use(errorHandler);
