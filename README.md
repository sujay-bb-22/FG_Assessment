# FlowGate

**FlowGate** is an API gateway and traffic-management platform built with the MERN stack. It lets authenticated users register upstream APIs, route requests through a controlled gateway, apply traffic policies, and inspect request activity, endpoint health, and analytics.

The project is implemented as a **single-instance modular monolith**. It focuses on secure upstream forwarding, owner-scoped endpoint management, request observability, and practical traffic controls.

## Contents

- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Screenshots](#screenshots)
- [Getting started](#getting-started)
- [Environment configuration](#environment-configuration)
- [Running FlowGate](#running-flowgate)
- [Health endpoints](#health-endpoints)
- [Testing and verification](#testing-and-verification)
- [API documentation](#api-documentation)
- [Security](#security)
- [Known limitations](#known-limitations)
- [Deployment status](#deployment-status)
- [AI-assisted development and Code0](#ai-assisted-development-and-code0)

## Features

### Authentication and access control

- User registration and login.
- Password hashing with bcrypt.
- JWT-based authentication.
- Process-local login and registration attempt limiting.
- Owner-scoped endpoint, log, analytics, and health access.

### Endpoint management

- Register and configure upstream API endpoints.
- Enable or disable endpoints.
- Configure allowed HTTP methods, rate limits, and circuit-breaker settings.
- Generate gateway keys and rotate them.
- Display a newly generated gateway key only once; store only its SHA-256 digest.

### API gateway and traffic controls

- Forward permitted requests to the upstream URL stored for the selected endpoint.
- Per-endpoint in-memory token-bucket rate limiting.
- Per-endpoint circuit-breaker state.
- Request and response size limits and upstream timeouts.
- Redirect rejection and request/response header filtering.

### Observability

- Sanitized, persisted gateway request logs.
- Request-log filtering and pagination.
- Overview and endpoint analytics.
- UTC-minute endpoint metrics.
- Endpoint health and circuit-breaker status views.

### Dashboard

- Responsive React interface.
- Login and registration pages.
- Overview, endpoint list and endpoint detail/edit pages.
- Request logs, analytics, health, and account settings.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, React Router, TanStack Query, Axios, Recharts, Lucide React |
| Backend | Node.js, Express 5 |
| Database | MongoDB, Mongoose |
| Validation | Zod |
| Authentication | bcryptjs, JSON Web Tokens |
| Security and transport | Helmet, CORS, ipaddr.js, Node.js HTTP(S) transport and DNS validation |
| Logging | Pino, pino-http |
| Testing | Node.js test runner, Supertest |
| Development | npm, concurrently |

## Architecture

FlowGate uses a modular-monolith architecture. The React client communicates with a versioned Express API. MongoDB stores users, endpoint configuration, request logs, and aggregated endpoint metrics. The gateway pipeline validates each outbound request before forwarding it to the configured upstream.

```mermaid
flowchart LR
    Browser[React dashboard] -->|HTTPS / JSON API / JWT| API[Express API]
    API --> Auth[Authentication and owner authorization]
    API --> EndpointManagement[Endpoint management]
    API --> Gateway[Gateway request pipeline]
    API --> Telemetry[Logs and analytics]
    Auth --> Users[(User)]
    EndpointManagement --> Endpoints[(Endpoint)]
    Gateway --> Key[Gateway-key digest check]
    Key --> RateLimit[Token bucket]
    RateLimit --> Breaker[Circuit breaker]
    Breaker --> Egress[DNS/IP validation and pinned transport]
    Egress --> Upstream[Configured upstream API]
    Gateway --> Logs[(RequestLog)]
    Gateway --> Metrics[(EndpointMetric)]
    Telemetry --> Logs
    Telemetry --> Metrics
```

### Backend organization

The backend separates responsibilities into:

- `config`: environment validation, database lifecycle, and logging.
- `routes` and `controllers`: HTTP routing and request handling.
- `validators`: request input validation.
- `middleware`: authentication, request processing, and error handling.
- `services`: authentication, endpoint management, telemetry, analytics, rate limiting, and circuit-breaker logic.
- `models`: Mongoose schemas and indexes.
- `security` and `gateway`: upstream URL/IP policy, path and header policy, DNS validation, pinned transport, timeouts, and response-size enforcement.

The frontend is organized around authentication context, protected routes, shared API access, dashboard layout, and feature pages.

See [docs/architecture.md](docs/architecture.md) for the detailed architecture and request lifecycle.

## Screenshots

The screenshots below are captured from the local FlowGate application.

### Login

![FlowGate login](docs/screenshots/login.webp)

### Overview dashboard

![FlowGate overview dashboard](docs/screenshots/overview.webp)

### Endpoint management

![FlowGate endpoint details](docs/screenshots/endpoints.webp)

### Request logs

![FlowGate request logs](docs/screenshots/request-logs.webp)

### Analytics

![FlowGate analytics](docs/screenshots/analytics.webp)

### Endpoint health

![FlowGate endpoint health](docs/screenshots/endpoint-health.webp)

## Getting started

### Prerequisites

- Node.js 20.19+ or 22.12+ (the project was developed and verified with Node.js 24.14.1).
- npm 10 or later.
- A reachable MongoDB instance, either local MongoDB or MongoDB Atlas.

### 1. Clone the repository

```bash
git clone https://github.com/sujay-bb-22/FG_Assessment.git
cd FG_Assessment
```

### 2. Install dependencies

Run these commands from the repository root:

```bash
npm install
npm install --prefix server
npm install --prefix client
```

### 3. Create the environment file

On Windows PowerShell:

```powershell
Copy-Item server\.env.example .env
```

Open the root `.env` file and configure the values described below. Do not commit or publish `.env`.

## Environment configuration

The backend loads `.env` from the repository root.

| Variable | Purpose | Example |
|---|---|---|
| `NODE_ENV` | Runtime environment | `development` |
| `PORT` | Backend listening port | `5000` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/flowgate` |
| `JWT_SECRET` | Private JWT signing secret, at least 32 characters | Generate a unique random value |
| `JWT_EXPIRES_IN` | JWT lifetime | `15m` |
| `CLIENT_ORIGIN` | Allowed frontend origin for CORS | `http://localhost:5173` |
| `LOG_LEVEL` | Pino logging level | `info` |

Generate a strong JWT secret using:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

For local MongoDB, the example URI is:

```text
mongodb://127.0.0.1:27017/flowgate
```

For MongoDB Atlas, use the connection string from your Atlas project and restrict database network access appropriately.

The checked-in `server/.env.example` is a template. Replace the JWT placeholder with a private random secret before starting the backend. Never place backend secrets in variables prefixed with `VITE_`; Vite variables are exposed to the browser bundle.

## Running FlowGate

From the repository root, start the frontend and backend together:

```bash
npm run dev
```

Default local addresses:

- Frontend: `http://localhost:5173/`
- Backend: `http://localhost:5000/`

To run either process independently:

```bash
npm run dev --prefix server
npm run dev --prefix client
```

The Vite development proxy forwards `/api` and `/health` requests to `http://localhost:5000`. `API_PROXY_TARGET` can be used to change the development proxy target. For a production frontend build, configure `VITE_API_BASE_URL` with the versioned API base URL.

## Health endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/health/live` | Liveness check; reports whether the API process is running. |
| `GET /api/v1/health/ready` | Readiness check; returns HTTP 200 when MongoDB is connected and HTTP 503 when it is not ready. |

These endpoints do not require authentication. The application also retains the earlier unversioned health paths as compatibility aliases.

## Testing and verification

The backend automated tests use Node.js's built-in test runner and Supertest. The end-to-end workflow uses a unique test database and a controlled upstream server when MongoDB is available.

Commands, run from the repository root:

```bash
npm test
npm run build
npm audit
npm audit --prefix server
npm audit --prefix client
```

### Recorded local verification

The final local verification reported for this project was:

- **Automated backend tests:** 43 passed, 0 failed.
- **Frontend production build:** successful.
- **Dependency audit:** no vulnerabilities reported at the time of the final audit.
- **Manual workflow checks:** registration/login, endpoint management, gateway forwarding, request logs, analytics, endpoint health views, and rate-limit exhaustion/refill behavior.

The rate-limit manual check confirmed successful requests followed by an HTTP 429 response when the configured token bucket was exhausted, then successful requests after token refill.

**Verification scope:** Circuit-breaker failure, open-state, and recovery behavior were not manually verified. The health interface and breaker configuration were inspected, but this README does not claim a completed manual breaker-failure test. These are local development results, not production or cloud-deployment results.

The E2E test requires a reachable MongoDB instance. If MongoDB is unavailable, the database-backed E2E case is skipped while database-independent tests can still run.

## API documentation

All application API routes use the `/api/v1` prefix. Protected routes require a bearer JWT. Gateway requests use the endpoint's one-time key in the `X-FlowGate-Key` header.

See [docs/api.md](docs/api.md) for:

- Authentication routes.
- Endpoint management routes.
- Gateway request format.
- Request-log and analytics routes.
- Health endpoints.
- Response formats, limits, and gateway behavior.

## Security

Security controls implemented in the application include:

- bcrypt password hashing and signed JWT authentication.
- Owner-scoped data access.
- One-time gateway-key display and digest-only key storage.
- HTTPS-only production upstream URLs.
- DNS resolution and public-IP validation at endpoint registration and on every gateway request.
- Pinned validated egress addresses and redirect rejection.
- Relative-path traversal checks.
- Request/response size limits and upstream timeouts.
- Request and response header allowlists.
- Sanitized request logging that excludes headers, bodies, credentials, and query values.
- Helmet security headers and CORS restricted to the configured client origin.

Read [docs/security.md](docs/security.md) before operating or exposing the gateway.

## Known limitations

- Rate-limit buckets, circuit-breaker state, and login-attempt counters are held in process memory. They reset when the backend restarts and are not shared between instances.
- Run a single backend instance for this MVP. Horizontal scaling requires shared state, such as Redis, for traffic-control and login-attempt state.
- The browser stores the JWT in memory. A page reload requires the user to sign in again.
- The project has not undergone a formal penetration test.
- Upstream application-level authentication is not managed by FlowGate; separate upstream credentials are not currently stored or injected.
- Circuit-breaker failure/open/recovery behavior has not been manually verified as part of the recorded manual checks.

## Deployment status

**FlowGate has not been deployed publicly.** The frontend production build and environment-based backend startup are prepared, but hosting, production database configuration, public DNS/TLS, final origins, and staging verification remain operator tasks.

The production readiness notes are documented in [docs/deployment.md](docs/deployment.md). Do not expose a public gateway until deployment configuration and staging security checks have been completed.

## AI-assisted development and Code0

Code0 was used through the Code0 VS Code extension during the planning and architecture stage. Its documented contribution was requirements exploration, workflow decomposition, and phased implementation planning.

Source implementation was completed with Codex-assisted development and direct developer work. The developer reviewed the code and ran the reported tests and local verification independently. Code0 is not credited with writing the application source code, running the test suite, or independently validating security controls.

See [docs/CODE0_USAGE.md](docs/CODE0_USAGE.md) for the activity record, contribution boundaries, and independent verification summary.