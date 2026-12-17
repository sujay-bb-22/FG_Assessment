import { RequestLog } from '../models/RequestLog.js';
import { EndpointMetric } from '../models/EndpointMetric.js';
import { logger } from '../config/logger.js';

const RETENTION_LOG_MS = 30 * 24 * 60 * 60 * 1000;
const RETENTION_METRIC_MS = 180 * 24 * 60 * 60 * 1000;
const minuteBucket = (date) => new Date(Math.floor(date.getTime() / 60_000) * 60_000);
const safeRelativePath = (path) => String(path || '/').split('?')[0].replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 512) || '/';

export async function recordTelemetry(event) {
  const timestamp = new Date(event.timestamp || Date.now());
  const durationMs = Math.max(0, Math.round(event.durationMs || 0));
  const success = event.outcome === 'success';
  const entry = {
    ownerId: event.ownerId,
    endpointId: event.endpointId,
    requestId: String(event.requestId).slice(0, 64),
    method: String(event.method).toUpperCase().slice(0, 10),
    relativePath: safeRelativePath(event.relativePath),
    statusCode: event.statusCode || null,
    durationMs,
    outcome: event.outcome,
    errorCode: event.errorCode ? String(event.errorCode).replace(/[^A-Z0-9_-]/gi, '').slice(0, 64) : null,
    timestamp,
    expiresAt: new Date(timestamp.getTime() + RETENTION_LOG_MS),
  };
  const bucketStart = minuteBucket(timestamp);
  try {
    await Promise.all([
      RequestLog.create(entry),
      updateMetric(event.ownerId, event.endpointId, bucketStart, durationMs, success),
    ]);
  } catch (error) {
    logger.error({ requestId: entry.requestId, endpointId: String(event.endpointId), name: error.name, code: error.code }, 'Gateway telemetry persistence failed');
  }
}

async function updateMetric(ownerId, endpointId, bucketStart, durationMs, success) {
  const filter = { ownerId, endpointId, bucketStart };
  const update = [{ $set: {
    ownerId,
    endpointId,
    bucketStart,
    requestCount: { $add: [{ $ifNull: ['$requestCount', 0] }, 1] },
    successCount: { $add: [{ $ifNull: ['$successCount', 0] }, success ? 1 : 0] },
    errorCount: { $add: [{ $ifNull: ['$errorCount', 0] }, success ? 0 : 1] },
    totalDurationMs: { $add: [{ $ifNull: ['$totalDurationMs', 0] }, durationMs] },
    minDurationMs: { $min: [{ $ifNull: ['$minDurationMs', durationMs] }, durationMs] },
    maxDurationMs: { $max: [{ $ifNull: ['$maxDurationMs', durationMs] }, durationMs] },
    expiresAt: { $ifNull: ['$expiresAt', new Date(bucketStart.getTime() + RETENTION_METRIC_MS)] },
  } }];
  try {
    await EndpointMetric.updateOne(filter, update, { upsert: true, updatePipeline: true });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    await EndpointMetric.updateOne(filter, update);
  }
}

export async function listRequestLogs(ownerId, query) {
  const filter = { ownerId };
  if (query.endpointId) filter.endpointId = query.endpointId;
  if (query.method) filter.method = query.method;
  if (query.statusCode) filter.statusCode = query.statusCode;
  if (query.outcome) filter.outcome = query.outcome;
  if (query.search) filter.relativePath = { $regex: query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  if (query.from || query.to) {
    filter.timestamp = {};
    if (query.from) filter.timestamp.$gte = new Date(query.from);
    if (query.to) filter.timestamp.$lte = new Date(query.to);
  }
  const [items, total] = await Promise.all([
    RequestLog.find(filter).sort({ timestamp: -1 }).skip((query.page - 1) * query.pageSize).limit(query.pageSize).lean(),
    RequestLog.countDocuments(filter),
  ]);
  return { items, page: query.page, pageSize: query.pageSize, total, pages: Math.ceil(total / query.pageSize) };
}

export async function getRequestLog(ownerId, logId) {
  return RequestLog.findOne({ _id: logId, ownerId }).lean();
}
