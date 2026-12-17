import test from 'node:test';
import assert from 'node:assert/strict';
import { clearAuthAttemptState, authAttemptLimiter } from '../../src/middleware/authAttemptLimiter.js';
import { registerSchema, loginSchema } from '../../src/validators/auth.js';
import { createEndpointSchema, updateEndpointSchema } from '../../src/validators/endpoint.js';
import { logsQuerySchema, analyticsRangeSchema } from '../../src/validators/telemetry.js';

test('auth validators normalize emails and enforce password length', () => {
  assert.equal(registerSchema.parse({ email: 'admin@example.com', password: 'a sufficiently long password' }).email, 'admin@example.com');
  assert.throws(() => registerSchema.parse({ email: 'admin@example.com', password: 'short' }));
  assert.throws(() => loginSchema.parse({ email: 'not-an-email', password: 'x' }));
});

test('endpoint validators apply defaults and reject invalid traffic policy bounds', () => {
  const valid = createEndpointSchema.parse({ name: 'Payments', baseUrl: 'https://example.com', allowedMethods: ['GET', 'GET'] });
  assert.equal(valid.rateLimit.capacity, 60);
  assert.deepEqual(valid.allowedMethods, ['GET']);
  assert.throws(() => updateEndpointSchema.parse({ rateLimit: { capacity: 0, refillIntervalMs: 1000 } }));
  assert.throws(() => updateEndpointSchema.parse({}));
});

test('log and analytics filters bound page sizes and date windows', () => {
  assert.throws(() => logsQuerySchema.parse({ pageSize: 101 }));
  assert.throws(() => logsQuerySchema.parse({ statusCode: 99 }));
  assert.throws(() => analyticsRangeSchema.parse({ from: '2020-01-01T00:00:00.000Z', to: new Date().toISOString() }));
});

test('auth attempt limiter returns 429 and Retry-After after bounded failures', () => {
  clearAuthAttemptState();
  let accepted = 0;
  let rejection;
  const req = { ip: '192.0.2.77', socket: { remoteAddress: '192.0.2.77' } };
  const res = { setHeader(name, value) { this[name.toLowerCase()] = value; } };
  for (let i = 0; i < 11; i += 1) authAttemptLimiter(req, res, (error) => { if (error) rejection = error; else accepted += 1; });
  assert.equal(accepted, 10);
  assert.equal(rejection.status, 429);
  assert.ok(Number(res['retry-after']) >= 1);
  clearAuthAttemptState();
});
