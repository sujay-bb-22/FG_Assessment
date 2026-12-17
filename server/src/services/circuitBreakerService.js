import { logger } from '../config/logger.js';

export class CircuitBreakerService {
  #states = new Map();
  #onTransition;

  constructor({ onTransition = () => {} } = {}) { this.#onTransition = onTransition; }

  #state(id) {
    const key = String(id);
    let state = this.#states.get(key);
    if (!state) {
      state = { state: 'CLOSED', failures: 0, openedAt: null, openUntil: null, probesInFlight: 0, probeSuccesses: 0, lastTransitionAt: null };
      this.#states.set(key, state);
    }
    return state;
  }

  #transition(id, state, next, now) {
    const previous = state.state;
    if (previous === next) return;
    state.state = next;
    state.lastTransitionAt = new Date(now);
    this.#onTransition({ endpointId: String(id), from: previous, to: next, at: state.lastTransitionAt });
  }

  acquire(endpointId, config, now = Date.now()) {
    const state = this.#state(endpointId);
    if (state.state === 'OPEN' && now >= state.openUntil) {
      state.probesInFlight = 0;
      state.probeSuccesses = 0;
      this.#transition(endpointId, state, 'HALF_OPEN', now);
    }
    if (state.state === 'OPEN') return { allowed: false, state: 'OPEN', retryAfterMs: Math.max(1, state.openUntil - now), probe: false };
    if (state.state === 'HALF_OPEN') {
      if (state.probesInFlight >= config.halfOpenProbes) return { allowed: false, state: 'HALF_OPEN', retryAfterMs: 1, probe: false };
      state.probesInFlight += 1;
      return { allowed: true, state: 'HALF_OPEN', retryAfterMs: 0, probe: true };
    }
    return { allowed: true, state: 'CLOSED', retryAfterMs: 0, probe: false };
  }

  recordSuccess(endpointId, config, permit = { probe: false }, now = Date.now()) {
    const state = this.#state(endpointId);
    if (state.state === 'HALF_OPEN' && permit.probe) {
      state.probesInFlight = Math.max(0, state.probesInFlight - 1);
      state.probeSuccesses += 1;
      if (state.probeSuccesses >= config.halfOpenProbes && state.probesInFlight === 0) {
        state.failures = 0;
        state.openUntil = null;
        this.#transition(endpointId, state, 'CLOSED', now);
      }
    } else if (state.state === 'CLOSED') state.failures = 0;
  }

  recordFailure(endpointId, config, permit = { probe: false }, now = Date.now()) {
    const state = this.#state(endpointId);
    if (state.state === 'HALF_OPEN') state.probesInFlight = Math.max(0, state.probesInFlight - (permit.probe ? 1 : 0));
    if (state.state === 'HALF_OPEN' || state.state === 'CLOSED' && ++state.failures >= config.failureThreshold) {
      state.failures = config.failureThreshold;
      state.openedAt = now;
      state.openUntil = now + config.openDurationMs;
      state.probeSuccesses = 0;
      state.probesInFlight = 0;
      this.#transition(endpointId, state, 'OPEN', now);
    }
  }

  release(endpointId, permit = { probe: false }) {
    const state = this.#states.get(String(endpointId));
    if (state?.state === 'HALF_OPEN' && permit.probe) state.probesInFlight = Math.max(0, state.probesInFlight - 1);
  }

  getState(endpointId, now = Date.now()) {
    const state = this.#states.get(String(endpointId));
    if (!state) return { state: 'CLOSED', failures: 0, openUntil: null, lastTransitionAt: null };
    if (state.state === 'OPEN' && now >= state.openUntil) return { ...state, state: 'HALF_OPEN' };
    return { ...state };
  }

  remove(endpointId) { this.#states.delete(String(endpointId)); }
  clear() { this.#states.clear(); }
}

export const circuitBreakers = new CircuitBreakerService({
  onTransition: ({ endpointId, from, to, at }) => logger.info({ endpointId, from, to, at }, 'Circuit breaker state changed'),
});

