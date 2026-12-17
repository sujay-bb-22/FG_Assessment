import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { HttpError } from '../../src/utils/httpError.js';

process.env.MONGODB_URI ??= 'mongodb://localhost/flowgate';
process.env.JWT_SECRET ??= 'integration-test-secret-'.padEnd(32, 'x');
process.env.LOG_LEVEL ??= 'silent';

const [{ app, errorHandler }, mongoose] = await Promise.all([
  import('../../src/app.js'),
  import('mongoose'),
]);

test('liveness succeeds without a database connection', async () => {
  const response = await request(app).get('/api/v1/health/live').expect(200);
  assert.deepEqual(response.body, { status: 'ok' });
  assert.ok(response.headers['x-request-id']);
});

test('readiness reports disconnected database as unavailable', async () => {
  const original = mongoose.default.connection.readyState;
  mongoose.default.connection.readyState = 0;
  try {
    const response = await request(app).get('/api/v1/health/ready').expect(503);
    assert.deepEqual(response.body, { status: 'not_ready', database: 'disconnected' });
  } finally {
    mongoose.default.connection.readyState = original;
  }
});

test('unknown routes return a safe, request-correlated 404', async () => {
  const response = await request(app).get('/api/v1/does-not-exist').expect(404);
  assert.equal(response.body.error.code, 'NOT_FOUND');
  assert.equal(response.body.error.requestId, response.headers['x-request-id']);
  assert.equal(response.body.error.message, 'The requested route was not found');
});

test('malformed JSON gets a safe, request-correlated error', async () => {
  const response = await request(app)
    .post('/api/v1/example')
    .set('content-type', 'application/json')
    .send('{"private":"value",')
    .expect(400);
  assert.deepEqual(response.body.error, {
    code: 'MALFORMED_JSON',
    message: 'Request body must contain valid JSON',
    requestId: response.headers['x-request-id'],
  });
  assert.doesNotMatch(JSON.stringify(response.body), /private|value/);
});

test('protected API routes reject missing and invalid bearer tokens without database access', async () => {
  const missing = await request(app).get('/api/v1/auth/me').expect(401);
  assert.equal(missing.body.error.code, 'AUTHENTICATION_REQUIRED');
  assert.equal(missing.body.error.requestId, missing.headers['x-request-id']);
  const invalid = await request(app).get('/api/v1/endpoints').set('authorization', 'Bearer forged.token.value').expect(401);
  assert.equal(invalid.body.error.code, 'INVALID_TOKEN');
});

test('gateway rejects malformed endpoint identifiers without database access', async () => {
  const response = await request(app).get('/api/v1/gateway/not-an-id/orders').expect(400);
  assert.equal(response.body.error.code, 'INVALID_ID');
  assert.equal(response.body.error.requestId, response.headers['x-request-id']);
});

test('unexpected errors return a generic response without leaking details', () => {
  const captured = {};
  const req = { id: 'test-request-id', log: { error: (fields) => { captured.log = fields; } } };
  const res = {
    status(code) { captured.status = code; return this; },
    json(body) { captured.body = body; return this; },
  };
  errorHandler(new Error('secret database URI'), req, res, () => {});
  assert.equal(captured.status, 500);
  assert.deepEqual(captured.body.error, {
    code: 'INTERNAL_ERROR', message: 'An unexpected error occurred', requestId: 'test-request-id',
  });
  assert.doesNotMatch(JSON.stringify(captured), /secret database URI/);
});

test('safe HTTP errors preserve server-side 5xx status codes', () => {
  const captured = {};
  const req = { id: 'upstream-request-id', log: { error: (fields) => { captured.log = fields; } } };
  const res = { status(code) { captured.status = code; return this; }, json(body) { captured.body = body; return this; } };
  errorHandler(new HttpError(503, 'CIRCUIT_OPEN', 'The upstream is temporarily unavailable'), req, res, () => {});
  assert.equal(captured.status, 503);
  assert.deepEqual(captured.body.error, { code: 'CIRCUIT_OPEN', message: 'The upstream is temporarily unavailable', requestId: 'upstream-request-id' });
});
