const buckets = new Map();
const cleanupTimer = setInterval(() => cleanupTokenBuckets(), 15 * 60 * 1000);
cleanupTimer.unref();

export function consumeToken(endpointId, { capacity, refillIntervalMs }, now = Date.now()) {
  let bucket = buckets.get(String(endpointId));
  if (!bucket) bucket = { tokens: capacity, updatedAt: now, lastSeenAt: now };
  const elapsed = Math.max(0, now - bucket.updatedAt);
  const refill = elapsed / refillIntervalMs;
  bucket.tokens = Math.min(capacity, bucket.tokens + refill);
  bucket.updatedAt = now;
  bucket.lastSeenAt = now;
  const allowed = bucket.tokens >= 1;
  if (allowed) bucket.tokens -= 1;
  const retryAfterSeconds = allowed ? 0 : Math.max(1, Math.ceil((1 - bucket.tokens) * refillIntervalMs / 1000));
  buckets.set(String(endpointId), bucket);
  if (buckets.size > 10000) cleanupTokenBuckets(now);
  return { allowed, limit: capacity, remaining: Math.floor(bucket.tokens), retryAfterSeconds };
}

export function cleanupTokenBuckets(now = Date.now(), idleMs = 60 * 60 * 1000) {
  for (const [id, bucket] of buckets) if (now - bucket.lastSeenAt > idleMs) buckets.delete(id);
}

export function clearTokenBuckets() { buckets.clear(); }
export function removeTokenBucket(endpointId) { buckets.delete(String(endpointId)); }
