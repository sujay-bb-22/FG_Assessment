# FlowGate

FlowGate is a modular API gateway and traffic-management dashboard. Administrators can register upstream services, issue one-time gateway keys, route requests through FlowGate, apply rate limits and circuit breakers, and inspect persisted request activity and analytics.

## Implemented features

- Administrator registration and login with bcrypt password hashing, short-lived JWTs, and login attempt limits.
- Owner-scoped endpoint management, enable/disable controls, gateway-key rotation, and safe one-time key display.
- HTTPS-only production upstreams with DNS/IP checks on every request, pinned egress addresses, no redirects, traversal protection, request/response size caps, timeouts, and header allowlists.
- Per-endpoint in-memory token buckets and circuit breakers.
- Sanitized gateway request logs with 30-day TTL retention and atomic UTC-minute endpoint metrics with 180-day retention.
- Database-backed overview, endpoint analytics, endpoint health, and request-log filtering/pagination.
- Responsive React dashboard with login/registration, overview, endpoints, endpoint detail/edit, request logs, analytics, health, and account settings.

## Architecture and stack

FlowGate is a single Node.js/Express modular monolith backed by MongoDB/Mongoose. Feature code is separated into routes, validators, middleware, services, models, gateway transport, and security policy modules. The React/Vite client uses React Router, TanStack Query, Axios, Recharts, and Lucide React. See [docs/architecture.md](docs/architecture.md) and [docs/api.md](docs/api.md).

## Prerequisites

- Node.js 20.19+ or 22.12+ (developed and verified with Node.js 24.14.1)
- npm 10+
- A reachable MongoDB instance; local MongoDB or MongoDB Atlas

## Install and configure (Windows PowerShell)

From the repository root:

```powershell
npm install
npm install --prefix server
npm install --prefix client
Copy-Item server\.env.example .env
notepad .env
```

Set `MONGODB_URI` to a reachable database, replace the placeholder `JWT_SECRET` with a private random value, and keep the `.env` file out of Git. Generate a suitable secret with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

The server resolves `.env` from the repository root regardless of whether it starts through the root scripts or directly from `server`. The checked-in example is a template; its JWT placeholder is intentionally rejected by configuration validation.

For a local MongoDB service, use `mongodb://127.0.0.1:27017/flowgate`. For Atlas, use the URI provided by your Atlas project and restrict its network access appropriately.

## Run locally

```powershell
npm run dev
```

The dashboard runs at `http://localhost:5173/` and the API at `http://localhost:5000/`.

Run either process independently:

```powershell
npm run dev --prefix server
npm run dev --prefix client
```

The Vite proxy forwards `/api` and `/health` to `http://localhost:5000`. Set `API_PROXY_TARGET` to change the development proxy or `VITE_API_BASE_URL` at client build time to select a deployed API URL. The API allows the configured `CLIENT_ORIGIN` only.

## API health

- `GET /api/v1/health/live` reports process liveness.
- `GET /api/v1/health/ready` returns HTTP 200 only while MongoDB is connected; otherwise it returns HTTP 503.

The prior unversioned health paths remain as compatibility aliases.

## Test and build

```powershell
npm test
npm run build
npm audit
npm audit --prefix server
npm audit --prefix client
```

The automated suite uses Node’s test runner and Supertest. It starts a temporary controlled HTTP upstream and runs a real database-backed end-to-end flow against a unique local test database when MongoDB is available. If MongoDB is unavailable, that end-to-end case is skipped and the database-independent tests still run. Its test database name is randomized and dropped when the workflow completes.

## Security and operating limits

Review [docs/security.md](docs/security.md) before exposing the API. Production upstream registrations must use HTTPS and resolve only to public unicast addresses. Gateway redirects are rejected. Raw gateway keys are never persisted; only SHA-256 digests are stored.

Rate-limit, breaker, and login-attempt state is process-local. It resets after restart and is not shared across server instances. Run one API instance for this MVP. The browser keeps the JWT in memory, so users sign in again after a reload. FlowGate has not been deployed publicly and is not a multi-instance service.

## Deployment readiness

The client production build and environment-based server startup are prepared. Hosting accounts, production database credentials, final public origins, DNS/TLS, and production deployment verification still need to be supplied by the operator. See [docs/deployment.md](docs/deployment.md); no deployment is claimed here.
