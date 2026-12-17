# FlowGate

FlowGate is a modular API traffic management platform. It will let administrators register upstream APIs, route traffic through a controlled gateway, apply rate limits and circuit breakers, and inspect request activity.

## Project status

The repository currently contains the Phase 1 foundation: Express/Vite development setup, validated server configuration, structured logging, MongoDB connection lifecycle, liveness/readiness endpoints, and a React application shell. Authentication, gateway routing, persistence models, and dashboard features are planned next and are not yet implemented.

## Stack

- Backend: Node.js ES modules, Express, MongoDB/Mongoose, Zod, Pino
- Frontend: React, Vite, React Router, TanStack Query, Axios, Recharts, Lucide
- Tests: Node.js built-in test runner, with Supertest available for HTTP integration tests

## Local setup

1. Install dependencies with `npm install` at the repository root and in `client` and `server` if needed.
2. Copy `server/.env.example` to `.env` in the repository root. Set a private `JWT_SECRET` of at least 32 characters and a reachable MongoDB URI.
3. Run `npm run dev` from the root. The API listens on port 5000 and Vite on port 5173.
4. Check `http://localhost:5000/health/live` and `/health/ready`.

Run `npm test` and `npm run build` from the root.

## Environment

See [server/.env.example](server/.env.example). The API validates configuration at startup. Keep real `.env` files out of Git. `CLIENT_ORIGIN` controls the allowed browser origin.

## Architecture

The server entry point owns startup and graceful shutdown. The Express app composes middleware and routes; config modules own environment, logging, and database setup. Feature modules will add routes, controllers, services, validators, models, and gateway policy separately. The client uses React Query for server state and a shared API client will be introduced with authentication.

## Security and limitations

The current batch establishes security headers, an explicit CORS origin, bounded JSON parsing, redacted structured logs, and environment-based secrets. The gateway is not implemented yet. Rate-limiter and circuit-breaker state are intended to be process-local for the single-instance MVP; restart resets that state and multiple instances will require a shared store such as Redis.

## Planned implementation sequence

1. Foundation (current): app bootstrap, environment validation, database lifecycle, health, frontend shell.
2. Authentication: administrator model, registration/login, password hashing, JWT middleware, brute-force controls.
3. Endpoint management: owner-scoped CRUD, validation, one-time gateway key display and rotation.
4. Gateway core: request identification, path and DNS policy, safe transport, header filtering, timeouts.
5. Traffic controls: token bucket and circuit-breaker state machines.
6. Observability: sanitized request logs, retention, analytics APIs.
7. Frontend: auth, endpoints, logs, analytics, health and breaker views.
8. Integration/security: ownership, SSRF, gateway and end-to-end scenarios.
9. Finalization: docs, deployment readiness, production verification.
