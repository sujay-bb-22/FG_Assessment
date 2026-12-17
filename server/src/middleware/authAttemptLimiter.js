import { HttpError } from '../utils/httpError.js';

const attempts = new Map();
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 10;

export function authAttemptLimiter(req, res, next) {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  let state = attempts.get(key);
  if (!state || now - state.startedAt >= WINDOW_MS) state = { startedAt: now, count: 0 };
  state.count += 1;
  attempts.set(key, state);
  if (state.count > MAX_ATTEMPTS) {
    const retryAfter = Math.max(1, Math.ceil((WINDOW_MS - (now - state.startedAt)) / 1000));
    res.setHeader('Retry-After', String(retryAfter));
    return next(new HttpError(429, 'AUTH_RATE_LIMITED', 'Too many authentication attempts. Try again later.'));
  }
  if (attempts.size > 10000) {
    for (const [address, entry] of attempts) if (now - entry.startedAt >= WINDOW_MS) attempts.delete(address);
  }
  return next();
}

export function clearAuthAttemptState() { attempts.clear(); }
