import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGODB_URI ??= 'mongodb://localhost/flowgate';
process.env.JWT_SECRET ??= 'unit-test-secret-'.padEnd(32, 'x');

test('environment schema has required secrets and safe defaults', async () => {
  const { parseEnvironment } = await import('../../src/config/env.js');
  const env = parseEnvironment({ MONGODB_URI: 'mongodb://localhost/flowgate', JWT_SECRET: 'a'.repeat(32) });
  assert.equal(env.NODE_ENV, 'development');
  assert.equal(typeof env.PORT, 'number');
  assert.ok(env.JWT_SECRET.length >= 32);
});

test('environment schema rejects short JWT secrets', async () => {
  const { parseEnvironment } = await import('../../src/config/env.js');
  assert.throws(() => parseEnvironment({ MONGODB_URI: 'mongodb://localhost/flowgate', JWT_SECRET: 'short' }));
});
