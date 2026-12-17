import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

process.env.MONGODB_URI ??= 'mongodb://127.0.0.1/flowgate';
process.env.JWT_SECRET ??= 'auth-unit-test-secret-'.padEnd(32, 'x');
process.env.LOG_LEVEL ??= 'silent';

const { hashPassword, verifyPassword, createAccessToken, verifyAccessToken, normalizeEmail } = await import('../../src/services/authService.js');

test('password hashes verify without exposing the original password', async () => {
  const hash = await hashPassword('a very long passphrase');
  assert.notEqual(hash, 'a very long passphrase');
  assert.equal(await verifyPassword('a very long passphrase', hash), true);
  assert.equal(await verifyPassword('incorrect passphrase', hash), false);
});

test('JWTs have strict issuer/audience and reject invalid or expired claims', () => {
  const token = createAccessToken('507f1f77bcf86cd799439011');
  assert.equal(verifyAccessToken(token).sub, '507f1f77bcf86cd799439011');
  assert.throws(() => verifyAccessToken('not.a.token'));
  const expired = jwt.sign({ sub: '507f1f77bcf86cd799439011', iss: 'flowgate', aud: 'flowgate-dashboard', exp: Math.floor(Date.now() / 1000) - 1 }, process.env.JWT_SECRET, { algorithm: 'HS256' });
  assert.throws(() => verifyAccessToken(expired));
});

test('email normalization is stable across case and whitespace', () => {
  assert.equal(normalizeEmail('  USER@Example.com '), 'user@example.com');
});
