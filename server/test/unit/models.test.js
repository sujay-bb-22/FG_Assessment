import test from 'node:test';
import assert from 'node:assert/strict';
import { User } from '../../src/models/User.js';
import { Endpoint } from '../../src/models/Endpoint.js';
import { RequestLog } from '../../src/models/RequestLog.js';
import { EndpointMetric } from '../../src/models/EndpointMetric.js';

test('user JSON never contains password hashes or normalized email internals', () => {
  const user = new User({ email: 'admin@example.com', normalizedEmail: 'admin@example.com', passwordHash: 'hash' });
  const json = user.toJSON();
  assert.equal('passwordHash' in json, false);
  assert.equal('normalizedEmail' in json, false);
});

test('endpoint JSON never contains the gateway key digest', () => {
  const endpoint = new Endpoint({
    ownerId: '507f1f77bcf86cd799439011', name: 'Upstream', baseUrl: 'https://example.com',
    gatewayKeyHash: 'a'.repeat(64), allowedMethods: ['GET'],
  });
  assert.equal('gatewayKeyHash' in endpoint.toJSON(), false);
});

test('telemetry schemas include retention and lookup indexes', () => {
  assert.ok(RequestLog.schema.indexes().some(([index, options]) => index.expiresAt === 1 && options.expireAfterSeconds === 0));
  assert.ok(EndpointMetric.schema.indexes().some(([index, options]) => index.expiresAt === 1 && options.expireAfterSeconds === 0));
  assert.ok(EndpointMetric.schema.indexes().some(([index, options]) => index.endpointId === 1 && index.bucketStart === 1 && options.unique));
});
