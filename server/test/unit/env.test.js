import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGODB_URI ??= 'mongodb://localhost/flowgate';
process.env.JWT_SECRET ??= 'unit-test-secret-'.padEnd(32, 'x');
process.env.LOG_LEVEL ??= 'silent';

const { parseEnvironment, loadEnvironment, environmentFile } = await import('../../src/config/env.js');
const valid = { MONGODB_URI: 'mongodb://127.0.0.1/flowgate', JWT_SECRET: 's'.repeat(40) };

test('parses valid environment and supplies defaults', () => {
  const env = parseEnvironment(valid);
  assert.equal(env.NODE_ENV, 'development');
  assert.equal(env.PORT, 5000);
  assert.equal(env.CLIENT_ORIGIN, 'http://localhost:5173');
});

test('reports missing required variables without exposing secret values', () => {
  assert.throws(() => parseEnvironment({}), /MONGODB_URI: is required/);
  assert.throws(() => parseEnvironment({ MONGODB_URI: valid.MONGODB_URI }), /JWT_SECRET/);
});

test('rejects invalid port and runtime mode', () => {
  assert.throws(() => parseEnvironment({ ...valid, PORT: '70000' }), /PORT/);
  assert.throws(() => parseEnvironment({ ...valid, PORT: 'not-a-port' }), /PORT/);
  assert.throws(() => parseEnvironment({ ...valid, NODE_ENV: 'staging' }), /NODE_ENV/);
});

test('rejects the checked-in JWT placeholder', () => {
  assert.throws(() => parseEnvironment({
    MONGODB_URI: valid.MONGODB_URI,
    JWT_SECRET: 'replace-with-a-random-secret-at-least-32-characters',
  }), /JWT_SECRET: must be a real secret, not a placeholder/);
});

test('validates JWT duration and exact browser origin', () => {
  assert.throws(() => parseEnvironment({ ...valid, JWT_EXPIRES_IN: '0s' }), /JWT_EXPIRES_IN/);
  assert.throws(() => parseEnvironment({ ...valid, JWT_EXPIRES_IN: '400d' }), /JWT_EXPIRES_IN/);
  assert.throws(() => parseEnvironment({ ...valid, CLIENT_ORIGIN: 'https://dashboard.example.com/path' }), /CLIENT_ORIGIN/);
  assert.equal(parseEnvironment({ ...valid, CLIENT_ORIGIN: 'https://dashboard.example.com' }).CLIENT_ORIGIN, 'https://dashboard.example.com');
});

test('loads dotenv from the repository root regardless of process working directory', async () => {
  assert.match(environmentFile, /FG_Project[\\/]\.env$/);
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const directory = await mkdtemp(join(tmpdir(), 'flowgate-env-'));
  const envFile = join(directory, '.env');
  try {
    await writeFile(envFile, `MONGODB_URI=${valid.MONGODB_URI}\nJWT_SECRET=${valid.JWT_SECRET}\n`);
    const loaded = loadEnvironment({ path: envFile, processEnv: {} });
    assert.equal(loaded.MONGODB_URI, valid.MONGODB_URI);
    assert.equal(loaded.JWT_SECRET, valid.JWT_SECRET);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
