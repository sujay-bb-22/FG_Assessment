import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ??= 'mongodb://127.0.0.1/flowgate';
process.env.JWT_SECRET ??= 'gateway-test-secret-'.padEnd(32, 'x');
process.env.LOG_LEVEL ??= 'silent';

const { sendUpstreamRequest } = await import('../../src/gateway/upstreamTransport.js');

let server;
let baseUrl;
test.before(async () => {
  server = http.createServer((req, res) => {
    if (req.url.includes('/redirect')) { res.writeHead(302, { location: 'http://127.0.0.1/private' }).end(); return; }
    if (req.url.includes('/large')) { res.end(Buffer.alloc(1024, 65)); return; }
    if (req.url.includes('/slow')) { setTimeout(() => res.end('late'), 150); return; }
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      res.setHeader('set-cookie', 'private=secret');
      res.end(JSON.stringify({ method: req.method, url: req.url, body: Buffer.concat(chunks).toString(), authorization: req.headers.authorization || null, cookie: req.headers.cookie || null }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});
test.after(async () => new Promise((resolve) => server.close(resolve)));

test('forwards method, relative path, query, and body while filtering credentials', async () => {
  const result = await sendUpstreamRequest({
    baseUrl, relativePath: '/items/5', search: '?page=2', method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer secret', cookie: 'sid=secret', 'x-flowgate-key': 'secret' },
    body: Buffer.from('{"ok":true}'), allowLoopback: true,
  });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(JSON.parse(result.body.toString()), { method: 'POST', url: '/api/items/5?page=2', body: '{"ok":true}', authorization: null, cookie: null });
  assert.deepEqual(result.headers['set-cookie'], ['private=secret']);
});

test('pins the validated DNS address used by the outgoing connection', async () => {
  let resolutions = 0;
  const result = await sendUpstreamRequest({
    baseUrl: baseUrl.replace('127.0.0.1', 'localhost'), relativePath: '/pinned', search: '', method: 'GET', allowLoopback: true,
    lookup: async () => { resolutions += 1; return [{ address: '127.0.0.1', family: 4 }]; },
  });
  assert.equal(resolutions, 1);
  assert.equal(result.statusCode, 200);
  assert.equal(JSON.parse(result.body.toString()).url, '/api/pinned');
});

test('rejects redirects and oversized upstream responses', async () => {
  await assert.rejects(sendUpstreamRequest({ baseUrl, relativePath: '/redirect', search: '', method: 'GET', allowLoopback: true }), { code: 'UPSTREAM_REDIRECT_REJECTED' });
  await assert.rejects(sendUpstreamRequest({ baseUrl, relativePath: '/large', search: '', method: 'GET', allowLoopback: true, maxResponseBytes: 10 }), { code: 'UPSTREAM_RESPONSE_TOO_LARGE' });
});

test('enforces upstream timeout', async () => {
  await assert.rejects(sendUpstreamRequest({ baseUrl, relativePath: '/slow', search: '', method: 'GET', allowLoopback: true, timeoutMs: 20 }), { code: 'ETIMEDOUT' });
});
