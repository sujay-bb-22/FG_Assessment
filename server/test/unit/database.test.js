import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/flowgate';
process.env.JWT_SECRET ??= 'database-test-secret-'.padEnd(32, 'x');
process.env.LOG_LEVEL ??= 'silent';

const [{ connectDatabase, disconnectDatabase }, mongoose] = await Promise.all([
  import('../../src/config/database.js'),
  import('mongoose'),
]);

test('disconnect is safe when MongoDB was never connected', async () => {
  assert.equal(mongoose.default.connection.readyState, 0);
  await disconnectDatabase();
  assert.equal(mongoose.default.connection.readyState, 0);
});

test('real MongoDB connection failure is bounded and reports an actionable safe error', async () => {
  const started = Date.now();
  await assert.rejects(
    connectDatabase({ serverSelectionTimeoutMS: 500 }),
    (error) => error.message === 'Unable to connect to MongoDB. Check MONGODB_URI and database availability.',
  );
  assert.ok(Date.now() - started < 5_000, 'connection should fail within the configured timeout');
  assert.equal(mongoose.default.connection.readyState, 0);
});
