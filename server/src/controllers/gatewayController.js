import { Endpoint } from '../models/Endpoint.js';
import { sendUpstreamRequest } from '../gateway/upstreamTransport.js';
import { normalizeRelativePath } from '../security/pathPolicy.js';
import { filterResponseHeaders } from '../security/headerPolicy.js';
import { matchesGatewayKey } from '../services/endpointService.js';
import { consumeToken } from '../services/tokenBucketService.js';
import { circuitBreakers } from '../services/circuitBreakerService.js';
import { recordTelemetry } from '../services/telemetryService.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const allowLoopback = process.env.NODE_ENV === 'test';
const getPath = (req, endpointId) => {
  let parsed;
  try { parsed = new URL(req.originalUrl, 'http://flowgate.invalid'); } catch { throw new HttpError(400, 'INVALID_GATEWAY_PATH', 'The gateway path is invalid'); }
  const prefix = `/api/v1/gateway/${endpointId}`;
  if (!parsed.pathname.startsWith(prefix)) throw new HttpError(400, 'INVALID_GATEWAY_PATH', 'The gateway path is invalid');
  return { relativePath: normalizeRelativePath(parsed.pathname.slice(prefix.length) || '/'), search: parsed.search };
};

async function persist(endpoint, req, path, values) {
  await recordTelemetry({
    ownerId: endpoint.ownerId,
    endpointId: endpoint._id,
    requestId: req.id,
    method: req.method,
    relativePath: path,
    ...values,
  });
}

export const gatewayController = asyncHandler(async (req, res) => {
  const endpointId = req.params.endpointId;
  const endpoint = await Endpoint.findById(endpointId).select('+gatewayKeyHash');
  if (!endpoint) throw new HttpError(404, 'ENDPOINT_NOT_FOUND', 'Endpoint was not found');
  if (!matchesGatewayKey(req.get('x-flowgate-key'), endpoint.gatewayKeyHash)) throw new HttpError(401, 'INVALID_GATEWAY_KEY', 'The gateway key is invalid');
  if (!endpoint.enabled) throw new HttpError(403, 'ENDPOINT_DISABLED', 'This endpoint is disabled');

  const { relativePath, search } = getPath(req, endpointId);
  const method = req.method.toUpperCase();
  if (!endpoint.allowedMethods.includes(method)) {
    res.setHeader('Allow', endpoint.allowedMethods.join(', '));
    throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'This method is not allowed for the endpoint');
  }

  const rate = consumeToken(endpoint.id, endpoint.rateLimit);
  res.setHeader('X-RateLimit-Limit', String(rate.limit));
  res.setHeader('X-RateLimit-Remaining', String(rate.remaining));
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    await persist(endpoint, req, relativePath, { statusCode: 429, durationMs: 0, outcome: 'rate_limited', errorCode: 'RATE_LIMITED' });
    throw new HttpError(429, 'RATE_LIMITED', 'Endpoint request limit exceeded');
  }

  const permit = circuitBreakers.acquire(endpoint.id, endpoint.circuitBreaker);
  if (!permit.allowed) {
    res.setHeader('Retry-After', String(Math.ceil(permit.retryAfterMs / 1000)));
    await persist(endpoint, req, relativePath, { statusCode: 503, durationMs: 0, outcome: 'circuit_open', errorCode: 'CIRCUIT_OPEN' });
    throw new HttpError(503, 'CIRCUIT_OPEN', 'The upstream is temporarily unavailable');
  }

  const startedAt = Date.now();
  const abortController = new AbortController();
  const abortOnClose = () => { if (!res.writableEnded) abortController.abort(); };
  res.once('close', abortOnClose);
  try {
    const upstream = await sendUpstreamRequest({
      baseUrl: endpoint.baseUrl,
      ...{ relativePath, search, method },
      headers: req.headers,
      body: Buffer.isBuffer(req.body) ? req.body : undefined,
      signal: abortController.signal,
      allowLoopback,
    });
    const durationMs = Date.now() - startedAt;
    if (upstream.statusCode >= 500) {
      circuitBreakers.recordFailure(endpoint.id, endpoint.circuitBreaker, permit);
      await persist(endpoint, req, relativePath, { statusCode: upstream.statusCode, durationMs, outcome: 'upstream_error', errorCode: 'UPSTREAM_5XX' });
    } else {
      circuitBreakers.recordSuccess(endpoint.id, endpoint.circuitBreaker, permit);
      await persist(endpoint, req, relativePath, { statusCode: upstream.statusCode, durationMs, outcome: upstream.statusCode < 400 ? 'success' : 'upstream_error', errorCode: upstream.statusCode < 400 ? null : 'UPSTREAM_4XX' });
    }
    res.status(upstream.statusCode);
    for (const [name, value] of Object.entries(filterResponseHeaders(upstream.headers))) res.setHeader(name, value);
    res.setHeader('Content-Length', String(upstream.body.length));
    res.end(upstream.body);
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const isClientAbort = error.code === 'ABORT_ERR';
    const isUpstreamFailure = !isClientAbort && (!error.status || error.status === 502 || error.status === 504);
    if (isUpstreamFailure) circuitBreakers.recordFailure(endpoint.id, endpoint.circuitBreaker, permit);
    else circuitBreakers.release(endpoint.id, permit);
    const isTimeout = error.code === 'ETIMEDOUT';
    await persist(endpoint, req, relativePath, {
      statusCode: error.status || (isTimeout ? 504 : null),
      durationMs,
      outcome: isTimeout ? 'timeout' : 'gateway_error',
      errorCode: isClientAbort ? 'CLIENT_CANCELLED' : error.code || 'UPSTREAM_FAILURE',
    });
    throw error instanceof HttpError ? error : new HttpError(isTimeout ? 504 : 502, isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_FAILURE', isTimeout ? 'The upstream request timed out' : 'The upstream request failed');
  } finally {
    res.off('close', abortOnClose);
  }
});
