# FlowGate architecture

FlowGate is a single-process modular monolith. The Express API owns identity, endpoint configuration, gateway execution, traffic policies, telemetry, and analytics. The React client communicates with versioned JSON APIs.

```mermaid
flowchart LR
  Browser[React dashboard] -->|Bearer JWT| API[Express API]
  API --> Auth[Authentication and owner authorization]
  API --> Endpoints[Endpoint management]
  API --> Telemetry[Logs and analytics APIs]
  Auth --> User[(User model)]
  Endpoints --> Endpoint[(Endpoint model)]
  API --> Gateway[Gateway request pipeline]
  Gateway --> Key[Gateway key digest check]
  Gateway --> Bucket[In-memory token bucket]
  Gateway --> Breaker[In-memory circuit breaker]
  Gateway --> Egress[DNS validation and pinned transport]
  Egress --> Upstream[Registered upstream only]
  Gateway --> Log[(RequestLog)]
  Gateway --> Metric[(EndpointMetric)]
  Telemetry --> Log
  Telemetry --> Metric
```

## Backend modules

- `config`: Zod-validated runtime settings, root-relative dotenv loading, Pino logger, and MongoDB lifecycle.
- `models`: `User`, `Endpoint`, `RequestLog`, and `EndpointMetric` Mongoose schemas and indexes.
- `routes` and `controllers`: versioned HTTP interface; gateway-specific control flow is isolated from ordinary CRUD.
- `services`: password/JWT operations, owner-scoped endpoint CRUD, telemetry persistence, analytics, token buckets, and breaker state.
- `middleware`: bearer authentication, login attempt limiting, object-ID validation, request IDs, JSON parsing, and safe error formatting.
- `security`: upstream URL/IP policy, relative path validation, and request/response header allowlists.
- `gateway`: core HTTP(S) transport, validated DNS address pinning, timeouts, and response-size enforcement.
- `client/src`: in-memory auth context, shared Axios client, protected routes, dashboard layout, and feature pages.

## Startup and request lifecycle

The server resolves `.env` relative to `server/src/config/env.js`, validates the required URI and JWT secret, then connects to MongoDB with a bounded selection timeout before opening the HTTP port. A request gets a generated UUID and response header. Logging omits headers, bodies, and query strings.

For gateway calls, FlowGate looks up the registered endpoint, checks its key digest and enabled state, validates path/method, checks the token bucket and breaker, resolves every current DNS answer, rejects restricted addresses, pins a checked address, and performs an HTTP(S) request to the stored base URL. It does not follow redirects. The response is limited and forwarded with an allowlist of headers. Sanitized request metadata and the endpoint’s UTC-minute metric are persisted.

## Data model and retention

- `User`: normalized unique email and bcrypt password digest. Password data is excluded from JSON.
- `Endpoint`: owner, base URL, allowlisted methods, SHA-256 gateway-key digest, rate/breaker settings, and enabled state.
- `RequestLog`: owner/endpoint/request IDs, method, query-free relative path, status, duration, outcome, safe error code, timestamp, and 30-day TTL.
- `EndpointMetric`: unique endpoint/minute record with request/success/error totals, duration sum/min/max, and 180-day TTL. Updates use MongoDB update-pipeline arithmetic; no p95 is claimed.

Endpoint deletion removes its logs and minute metrics and evicts its local policy state. Telemetry write failures are logged with a request ID and do not replace the gateway response.

## Scaling limits

The MVP uses process memory for token buckets, circuit breakers, and login attempt counters. Restarts reset those maps; multiple API processes would enforce independent limits and breaker state. Use a single backend instance. Shared state such as Redis would be required before horizontal scaling. MongoDB remains the durable store for users, endpoints, request logs, and endpoint metrics.
