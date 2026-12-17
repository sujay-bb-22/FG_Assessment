import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGODB_URI ??= 'mongodb://127.0.0.1/flowgate';
process.env.JWT_SECRET ??= 'traffic-test-secret-'.padEnd(32, 'x');
process.env.LOG_LEVEL ??= 'silent';

const [{ CircuitBreakerService }, { clearTokenBuckets, consumeToken }] = await Promise.all([
  import('../../src/services/circuitBreakerService.js'),
  import('../../src/services/tokenBucketService.js'),
]);

const bucketConfig = { capacity: 10, refillIntervalMs: 1000 };
const breakerConfig = { failureThreshold: 2, openDurationMs: 1000, halfOpenProbes: 2 };

test('token bucket enforces capacity, refills fractions, and isolates endpoints', () => {
  clearTokenBuckets();
  assert.equal(consumeToken('a', { capacity: 2, refillIntervalMs: 1000 }, 1000).allowed, true);
  assert.equal(consumeToken('a', { capacity: 2, refillIntervalMs: 1000 }, 1000).allowed, true);
  const rejected = consumeToken('a', { capacity: 2, refillIntervalMs: 1000 }, 1000);
  assert.equal(rejected.allowed, false);
  assert.equal(rejected.retryAfterSeconds, 1);
  assert.equal(consumeToken('b', { capacity: 2, refillIntervalMs: 1000 }, 1000).allowed, true);
  assert.equal(consumeToken('a', { capacity: 2, refillIntervalMs: 1000 }, 2000).allowed, true);
});

test('synchronous token admission remains atomic under concurrent callers', async () => {
  clearTokenBuckets();
  const results = await Promise.all(Array.from({ length: 100 }, () => Promise.resolve().then(() => consumeToken('parallel', bucketConfig, 5000))));
  assert.equal(results.filter((result) => result.allowed).length, 10);
});

test('breaker transitions CLOSED to OPEN to HALF_OPEN and closes after successful probes', () => {
  const transitions = [];
  const breaker = new CircuitBreakerService({ onTransition: (event) => transitions.push(event) });
  breaker.recordFailure('endpoint', breakerConfig, {}, 1000);
  assert.equal(breaker.getState('endpoint', 1000).state, 'CLOSED');
  breaker.recordFailure('endpoint', breakerConfig, {}, 1001);
  assert.equal(breaker.getState('endpoint', 1001).state, 'OPEN');
  assert.equal(breaker.acquire('endpoint', breakerConfig, 1500).allowed, false);
  const first = breaker.acquire('endpoint', breakerConfig, 2001);
  const second = breaker.acquire('endpoint', breakerConfig, 2001);
  assert.equal(first.state, 'HALF_OPEN');
  assert.equal(second.allowed, true);
  assert.equal(breaker.acquire('endpoint', breakerConfig, 2001).allowed, false);
  breaker.recordSuccess('endpoint', breakerConfig, first, 2002);
  assert.equal(breaker.getState('endpoint', 2002).state, 'HALF_OPEN');
  breaker.recordSuccess('endpoint', breakerConfig, second, 2003);
  assert.equal(breaker.getState('endpoint', 2003).state, 'CLOSED');
  assert.deepEqual(transitions.map(({ from, to }) => [from, to]), [['CLOSED', 'OPEN'], ['OPEN', 'HALF_OPEN'], ['HALF_OPEN', 'CLOSED']]);
});

test('failed half-open probe reopens the circuit and extends open time', () => {
  const breaker = new CircuitBreakerService();
  breaker.recordFailure('x', { ...breakerConfig, halfOpenProbes: 1 }, {}, 10);
  breaker.recordFailure('x', { ...breakerConfig, halfOpenProbes: 1 }, {}, 11);
  const probe = breaker.acquire('x', { ...breakerConfig, halfOpenProbes: 1 }, 1011);
  breaker.recordFailure('x', { ...breakerConfig, halfOpenProbes: 1 }, probe, 1012);
  assert.equal(breaker.getState('x', 1012).state, 'OPEN');
  assert.equal(breaker.acquire('x', { ...breakerConfig, halfOpenProbes: 1 }, 1500).allowed, false);
});

test('half-open probe admission stays within allowance for concurrent calls', async () => {
  const breaker = new CircuitBreakerService();
  breaker.recordFailure('parallel', { ...breakerConfig, halfOpenProbes: 2 }, {}, 10);
  breaker.recordFailure('parallel', { ...breakerConfig, halfOpenProbes: 2 }, {}, 11);
  const admissions = await Promise.all(Array.from({ length: 20 }, () => Promise.resolve().then(() => breaker.acquire('parallel', { ...breakerConfig, halfOpenProbes: 2 }, 1011))));
  assert.equal(admissions.filter((permit) => permit.allowed).length, 2);
});

test('a client-side rejection releases a half-open probe slot without counting a failure', () => {
  const breaker = new CircuitBreakerService();
  const config = { ...breakerConfig, halfOpenProbes: 1 };
  breaker.recordFailure('release', config, {}, 10);
  breaker.recordFailure('release', config, {}, 11);
  const first = breaker.acquire('release', config, 1011);
  breaker.release('release', first);
  assert.equal(breaker.getState('release', 1011).state, 'HALF_OPEN');
  assert.equal(breaker.acquire('release', config, 1011).allowed, true);
});
