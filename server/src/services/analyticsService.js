import { Endpoint } from '../models/Endpoint.js';
import { EndpointMetric } from '../models/EndpointMetric.js';
import { RequestLog } from '../models/RequestLog.js';
import mongoose from 'mongoose';
import { circuitBreakers } from './circuitBreakerService.js';

const defaultFrom = (days = 1) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

export async function getOverview(ownerId, { from = defaultFrom(1), to = new Date() } = {}) {
  const [endpointCounts, totals, volume, usage, endpoints] = await Promise.all([
    Endpoint.aggregate([
      { $match: { ownerId } },
      { $group: { _id: null, endpointCount: { $sum: 1 }, enabledCount: { $sum: { $cond: ['$enabled', 1, 0] } } } },
    ]),
    RequestLog.aggregate([
      { $match: { ownerId, timestamp: { $gte: from, $lte: to } } },
      { $group: { _id: null, totalRequests: { $sum: 1 }, successfulRequests: { $sum: { $cond: [{ $eq: ['$outcome', 'success'] }, 1, 0] } }, totalDurationMs: { $sum: '$durationMs' } } },
    ]),
    EndpointMetric.aggregate([
      { $match: { ownerId, bucketStart: { $gte: minuteBucket(from), $lte: to } } },
      { $group: { _id: '$bucketStart', requests: { $sum: '$requestCount' }, successes: { $sum: '$successCount' }, errors: { $sum: '$errorCount' }, totalDurationMs: { $sum: '$totalDurationMs' } } },
      { $sort: { _id: 1 } },
    ]),
    EndpointMetric.aggregate([
      { $match: { ownerId, bucketStart: { $gte: from, $lte: to } } },
      { $group: { _id: '$endpointId', requests: { $sum: '$requestCount' }, successes: { $sum: '$successCount' }, errors: { $sum: '$errorCount' }, totalDurationMs: { $sum: '$totalDurationMs' } } },
      { $sort: { requests: -1 } }, { $limit: 20 },
    ]),
    Endpoint.find({ ownerId }).select('name enabled').lean(),
  ]);
  const total = totals[0] || { totalRequests: 0, successfulRequests: 0, totalDurationMs: 0 };
  const totalRequests = total.totalRequests;
  const breakerDistribution = { CLOSED: 0, OPEN: 0, HALF_OPEN: 0 };
  for (const endpoint of endpoints) breakerDistribution[circuitBreakers.getState(endpoint._id).state] += 1;
  const endpointNames = new Map(endpoints.map((endpoint) => [String(endpoint._id), endpoint.name]));
  const endpointUsage = usage.map((item) => ({ ...item, endpointId: item._id, endpointName: endpointNames.get(String(item._id)) || 'Deleted endpoint' })).map(({ _id, ...item }) => item);
  return {
    range: { from, to },
    metrics: {
      totalRequests,
      successfulRequests: total.successfulRequests,
      failedRequests: totalRequests - total.successfulRequests,
      successRate: totalRequests ? total.successfulRequests / totalRequests : 0,
      averageLatencyMs: totalRequests ? total.totalDurationMs / totalRequests : 0,
      endpointCount: endpoints.length,
      enabledEndpointCount: endpointCounts[0]?.enabledCount || 0,
    },
    breakerDistribution,
    volume: volume.map((item) => ({ bucketStart: item._id, requests: item.requests, successes: item.successes, errors: item.errors, averageLatencyMs: item.requests ? item.totalDurationMs / item.requests : 0 })),
    endpointUsage,
  };
}

export async function getEndpointAnalytics(ownerId, endpointId, { from = defaultFrom(7), to = new Date() } = {}) {
  const objectId = new mongoose.Types.ObjectId(endpointId);
  const filter = { ownerId, endpointId: objectId, bucketStart: { $gte: minuteBucket(from), $lte: to } };
  const [metrics, statuses, recent] = await Promise.all([
    EndpointMetric.aggregate([
      { $match: filter },
      { $group: { _id: '$bucketStart', requests: { $sum: '$requestCount' }, successes: { $sum: '$successCount' }, errors: { $sum: '$errorCount' }, totalDurationMs: { $sum: '$totalDurationMs' }, minDurationMs: { $min: '$minDurationMs' }, maxDurationMs: { $max: '$maxDurationMs' } } },
      { $sort: { _id: 1 } },
    ]),
    RequestLog.aggregate([
      { $match: { ownerId, endpointId: objectId, timestamp: { $gte: from, $lte: to } } },
      { $group: { _id: '$statusCode', count: { $sum: 1 } } }, { $sort: { _id: 1 } },
    ]),
    RequestLog.find({ ownerId, endpointId: objectId }).sort({ timestamp: -1 }).limit(10).lean(),
  ]);
  const requestCount = metrics.reduce((sum, item) => sum + item.requests, 0);
  const successCount = metrics.reduce((sum, item) => sum + item.successes, 0);
  const totalDuration = metrics.reduce((sum, item) => sum + item.totalDurationMs, 0);
  return {
    range: { from, to },
    summary: { requestCount, successCount, errorCount: requestCount - successCount, averageDurationMs: requestCount ? totalDuration / requestCount : 0 },
    timeSeries: metrics.map((item) => ({ bucketStart: item._id, ...item, averageDurationMs: item.requests ? item.totalDurationMs / item.requests : 0 })),
    statusDistribution: statuses.map((item) => ({ statusCode: item._id, count: item.count })),
    recentActivity: recent,
  };
}

export async function getEndpointHealth(ownerId, endpointId) {
  const endpoint = await Endpoint.findOne({ _id: endpointId, ownerId }).select('enabled circuitBreaker').lean();
  if (!endpoint) return null;
  const now = new Date();
  const from = new Date(now.getTime() - 5 * 60_000);
  const [recent] = await RequestLog.aggregate([
    { $match: { ownerId, endpointId: endpoint._id, timestamp: { $gte: from, $lte: now } } },
    { $group: { _id: null, requests: { $sum: 1 }, failures: { $sum: { $cond: [{ $in: ['$outcome', ['upstream_error', 'timeout', 'gateway_error']] }, 1, 0] } }, averageLatencyMs: { $avg: '$durationMs' }, lastRequestAt: { $max: '$timestamp' } } },
  ]);
  const breaker = circuitBreakers.getState(endpoint._id);
  const stats = recent || { requests: 0, failures: 0, averageLatencyMs: 0, lastRequestAt: null };
  const health = !endpoint.enabled ? 'disabled' : stats.requests === 0 ? 'unknown' : stats.failures / stats.requests >= 0.5 ? 'degraded' : 'healthy';
  return { endpointId: String(endpoint._id), enabled: endpoint.enabled, health, breaker, window: { from, to: now }, recent: stats };
}

function minuteBucket(date) { return new Date(Math.floor(date.getTime() / 60_000) * 60_000); }
