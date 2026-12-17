import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_SECRET ??= 'flowgate-e2e-secret-'.padEnd(40, 'x');
process.env.MONGODB_URI = `mongodb://127.0.0.1:27017/flowgate_test_${randomUUID().replaceAll('-', '')}`;

const [{ app }, mongooseModule, { connectDatabase, disconnectDatabase }] = await Promise.all([
  import('../../src/app.js'),
  import('mongoose'),
  import('../../src/config/database.js'),
]);
const mongoose = mongooseModule.default;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('complete auth, endpoint, gateway, telemetry, policy, rotation, and owner-isolation workflow', async (t) => {
  try {
    await connectDatabase({ serverSelectionTimeoutMS: 700 });
  } catch {
    t.skip('Local MongoDB is unavailable; set up MongoDB to run the database-backed E2E workflow');
    return;
  }

  let upstream;
  try {
    await mongoose.connection.syncIndexes();
    upstream = http.createServer((req, res) => {
      if (req.url.includes('/fail')) { res.writeHead(503, { 'set-cookie': 'upstream=private' }).end('service failed'); return; }
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        res.setHeader('content-type', 'application/json');
        res.setHeader('set-cookie', 'upstream=private');
        res.writeHead(req.method === 'POST' ? 201 : 200);
        res.end(JSON.stringify({ path: req.url, method: req.method, body: Buffer.concat(chunks).toString(), authorization: req.headers.authorization || null, cookie: req.headers.cookie || null }));
      });
    });
    await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
    const upstreamUrl = `http://127.0.0.1:${upstream.address().port}/base`;

    const email = `admin-${randomUUID()}@example.test`;
    const password = 'correct horse battery staple';
    const registered = await request(app).post('/api/v1/auth/register').send({ email, password }).expect(201);
    const token = registered.body.data.token;
    assert.equal(registered.body.data.user.email, email);
    assert.equal('passwordHash' in registered.body.data.user, false);
    await request(app).post('/api/v1/auth/register').send({ email, password }).expect(409);
    const invalidLogin = await request(app).post('/api/v1/auth/login').send({ email, password: 'wrong password' }).expect(401);
    assert.equal(invalidLogin.body.error.message, 'Email or password is incorrect');
    const loggedIn = await request(app).post('/api/v1/auth/login').send({ email, password }).expect(200);
    const auth = { Authorization: `Bearer ${loggedIn.body.data.token}` };
    await request(app).get('/api/v1/auth/me').set(auth).expect(200);

    const created = await request(app).post('/api/v1/endpoints').set(auth).send({
      name: 'Controlled upstream', description: 'Local test server', baseUrl: upstreamUrl,
      allowedMethods: ['GET', 'POST'], rateLimit: { capacity: 2, refillIntervalMs: 100 },
      circuitBreaker: { failureThreshold: 1, openDurationMs: 1000, halfOpenProbes: 1 },
    }).expect(201);
    const endpoint = created.body.data.endpoint;
    const oldKey = created.body.data.gatewayKey;
    assert.equal('gatewayKeyHash' in endpoint, false);
    assert.match(oldKey, /^fg_/);
    await request(app).patch(`/api/v1/endpoints/${endpoint._id}`).set(auth).send({ name: 'Updated controlled upstream' }).expect(200);
    const updatedEndpoint = await request(app).get(`/api/v1/endpoints/${endpoint._id}`).set(auth).expect(200);
    assert.equal(updatedEndpoint.body.data.name, 'Updated controlled upstream');

    const otherEmail = `other-${randomUUID()}@example.test`;
    const other = await request(app).post('/api/v1/auth/register').send({ email: otherEmail, password }).expect(201);
    const otherAuth = { Authorization: `Bearer ${other.body.data.token}` };
    const otherList = await request(app).get('/api/v1/endpoints').set(otherAuth).expect(200);
    assert.equal(otherList.body.data.total, 0);
    await request(app).get(`/api/v1/endpoints/${endpoint._id}`).set(otherAuth).expect(404);

    const gatewayPath = `/api/v1/gateway/${endpoint._id}`;
    await request(app).get(`${gatewayPath}/ok`).set('X-FlowGate-Key', 'fg_wrong-key').expect(401);
    const methodRejected = await request(app).put(`${gatewayPath}/ok`).set('X-FlowGate-Key', oldKey).expect(405);
    assert.match(methodRejected.headers.allow, /GET/);
    await request(app).get(`${gatewayPath}/%252e%252e/private`).set('X-FlowGate-Key', oldKey).expect(400);
    await request(app).patch(`/api/v1/endpoints/${endpoint._id}`).set(auth).send({ enabled: false }).expect(200);
    await request(app).get(`${gatewayPath}/ok`).set('X-FlowGate-Key', oldKey).expect(403);
    await request(app).patch(`/api/v1/endpoints/${endpoint._id}`).set(auth).send({ enabled: true }).expect(200);
    const forwarded = await request(app).post(`${gatewayPath}/orders/7?expand=true`).set('X-FlowGate-Key', oldKey).set('Content-Type', 'application/json').set('Authorization', 'Bearer caller-secret').set('Cookie', 'session=private').send('{"amount":12}').expect(201);
    assert.deepEqual(forwarded.body, { path: '/base/orders/7?expand=true', method: 'POST', body: '{"amount":12}', authorization: null, cookie: null });
    assert.equal(forwarded.headers['set-cookie'], undefined);
    await request(app).get(`${gatewayPath}/ok`).set('X-FlowGate-Key', oldKey).expect(200);
    const limited = await request(app).get(`${gatewayPath}/ok`).set('X-FlowGate-Key', oldKey).expect(429);
    assert.equal(limited.body.error.code, 'RATE_LIMITED');
    assert.ok(limited.headers['retry-after']);
    await wait(120);

    const failed = await request(app).get(`${gatewayPath}/fail`).set('X-FlowGate-Key', oldKey).expect(503);
    assert.equal(failed.text, 'service failed');
    await wait(120);
    await request(app).get(`${gatewayPath}/ok`).set('X-FlowGate-Key', oldKey).expect(503);
    await wait(1050);
    await request(app).get(`${gatewayPath}/ok`).set('X-FlowGate-Key', oldKey).expect(200);

    const logs = await request(app).get('/api/v1/logs?page=1&pageSize=50').set(auth).expect(200);
    assert.ok(logs.body.data.items.length >= 6);
    assert.equal(logs.body.data.items.some((entry) => JSON.stringify(entry).includes('caller-secret')), false);
    const filtered = await request(app).get(`/api/v1/logs?endpointId=${endpoint._id}&outcome=success`).set(auth).expect(200);
    assert.ok(filtered.body.data.items.every((entry) => entry.outcome === 'success'));
    const overview = await request(app).get('/api/v1/analytics/overview').set(auth).expect(200);
    assert.ok(overview.body.data.metrics.totalRequests >= 6);
    const endpointAnalytics = await request(app).get(`/api/v1/endpoints/${endpoint._id}/analytics`).set(auth).expect(200);
    assert.ok(endpointAnalytics.body.data.summary.requestCount >= 6);
    const health = await request(app).get(`/api/v1/endpoints/${endpoint._id}/health`).set(auth).expect(200);
    assert.equal(health.body.data.breaker.state, 'CLOSED');

    const rotated = await request(app).post(`/api/v1/endpoints/${endpoint._id}/rotate-key`).set(auth).expect(200);
    const newKey = rotated.body.data.gatewayKey;
    assert.notEqual(newKey, oldKey);
    await request(app).get(`${gatewayPath}/ok`).set('X-FlowGate-Key', oldKey).expect(401);
    await request(app).get(`${gatewayPath}/ok`).set('X-FlowGate-Key', newKey).expect(200);

    await request(app).delete(`/api/v1/endpoints/${endpoint._id}`).set(auth).expect(204);
    const afterDelete = await request(app).get(`/api/v1/logs?endpointId=${endpoint._id}`).set(auth).expect(200);
    assert.equal(afterDelete.body.data.total, 0);
  } finally {
    if (upstream?.listening) await new Promise((resolve) => upstream.close(resolve));
    await mongoose.connection.dropDatabase().catch(() => {});
    await disconnectDatabase();
  }
});
