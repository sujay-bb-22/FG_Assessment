import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Endpoint } from '../models/Endpoint.js';
import { RequestLog } from '../models/RequestLog.js';
import { EndpointMetric } from '../models/EndpointMetric.js';
import { validateUpstreamUrl } from '../security/ipPolicy.js';
import { HttpError } from '../utils/httpError.js';
import { circuitBreakers } from './circuitBreakerService.js';
import { removeTokenBucket } from './tokenBucketService.js';

const digestKey = (key) => createHash('sha256').update(key).digest('hex');
const newGatewayKey = () => `fg_${randomBytes(32).toString('base64url')}`;
const allowLoopback = process.env.NODE_ENV === 'test';
const serialize = (endpoint) => endpoint?.toJSON ? endpoint.toJSON() : endpoint;

export async function createEndpoint(ownerId, input) {
  await validateUpstreamUrl(input.baseUrl, { allowLoopback });
  const key = newGatewayKey();
  const endpoint = await Endpoint.create({ ...input, ownerId, gatewayKeyHash: digestKey(key) });
  return { endpoint: serialize(endpoint), gatewayKey: key };
}

export async function listEndpoints(ownerId, { page, pageSize }) {
  const filter = { ownerId };
  const [items, total] = await Promise.all([
    Endpoint.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    Endpoint.countDocuments(filter),
  ]);
  return { items: items.map(serialize), page, pageSize, total, pages: Math.ceil(total / pageSize) };
}

export async function getEndpoint(ownerId, endpointId) {
  const endpoint = await Endpoint.findOne({ _id: endpointId, ownerId });
  if (!endpoint) throw new HttpError(404, 'ENDPOINT_NOT_FOUND', 'Endpoint was not found');
  return serialize(endpoint);
}

export async function updateEndpoint(ownerId, endpointId, input) {
  if (input.baseUrl) await validateUpstreamUrl(input.baseUrl, { allowLoopback });
  const endpoint = await Endpoint.findOneAndUpdate({ _id: endpointId, ownerId }, { $set: input }, { returnDocument: 'after', runValidators: true });
  if (!endpoint) throw new HttpError(404, 'ENDPOINT_NOT_FOUND', 'Endpoint was not found');
  return serialize(endpoint);
}

export async function deleteEndpoint(ownerId, endpointId) {
  const endpoint = await Endpoint.findOneAndDelete({ _id: endpointId, ownerId });
  if (!endpoint) throw new HttpError(404, 'ENDPOINT_NOT_FOUND', 'Endpoint was not found');
  await Promise.all([
    RequestLog.deleteMany({ ownerId, endpointId }),
    EndpointMetric.deleteMany({ ownerId, endpointId }),
  ]);
  circuitBreakers.remove(endpointId);
  removeTokenBucket(endpointId);
}

export async function rotateGatewayKey(ownerId, endpointId) {
  const key = newGatewayKey();
  const endpoint = await Endpoint.findOneAndUpdate(
    { _id: endpointId, ownerId },
    { $set: { gatewayKeyHash: digestKey(key) } },
    { returnDocument: 'after', runValidators: true },
  );
  if (!endpoint) throw new HttpError(404, 'ENDPOINT_NOT_FOUND', 'Endpoint was not found');
  return { endpoint: serialize(endpoint), gatewayKey: key };
}

export function matchesGatewayKey(rawKey, expectedHash) {
  if (typeof rawKey !== 'string' || typeof expectedHash !== 'string') return false;
  const actual = Buffer.from(digestKey(rawKey), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && actual.length > 0 && timingSafeEqual(actual, expected);
}

export function hashGatewayKey(rawKey) { return digestKey(rawKey); }
