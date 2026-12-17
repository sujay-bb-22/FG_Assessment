# FlowGate API

All routes use the `/api/v1` prefix. Protected routes require `Authorization: Bearer <JWT>`. JSON success responses use `{ "data": ... }`. Errors use `{ "error": { "code", "message", "requestId" } }`. Every response carries `X-Request-Id`.

Protected reads and writes are scoped to the authenticated user. Pagination defaults to 50 and is capped at 100.

## Health

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health/live` | No | Process liveness |
| GET | `/health/ready` | No | MongoDB readiness; HTTP 503 while disconnected |

## Authentication

| Method | Path | Body / response |
| --- | --- | --- |
| POST | `/auth/register` | `{ "email", "password" }`; returns `{ user, token }` |
| POST | `/auth/login` | `{ "email", "password" }`; returns `{ user, token }` |
| GET | `/auth/me` | Returns the current `{ user }` |

Passwords must be 12–128 characters. Email is normalized to lowercase. Invalid email/password pairs receive the same message. Register and login share a process-local attempt limit of 10 per IP per minute.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/endpoints?page=1&pageSize=50` | Owner-scoped endpoint page |
| POST | `/endpoints` | Register an upstream; returns the endpoint and its newly generated gateway key once |
| GET | `/endpoints/:id` | Owner-scoped endpoint detail |
| PATCH | `/endpoints/:id` | Update name, URL, methods, policies, or enabled state |
| DELETE | `/endpoints/:id` | Delete endpoint plus its logs and metrics |
| POST | `/endpoints/:id/rotate-key` | Replace key immediately; returns the new key once |
| GET | `/endpoints/:id/analytics` | Endpoint summary, minute series, status distribution, recent activity |
| GET | `/endpoints/:id/health` | Recent five-minute health and breaker state |

Creation body example:

```json
{
  "name": "Payments API",
  "description": "Payment processing upstream",
  "baseUrl": "https://payments.example.com/v1",
  "allowedMethods": ["GET", "POST"],
  "rateLimit": { "capacity": 60, "refillIntervalMs": 1000 },
  "circuitBreaker": { "failureThreshold": 5, "openDurationMs": 30000, "halfOpenProbes": 1 },
  "enabled": true
}
```

Production upstream URLs must use HTTPS, have no user info/query/fragment, and resolve only to public unicast IPs. Endpoint defaults are 60 tokens, one token per second, five consecutive upstream failures, a 30-second open period, and one half-open probe.

## Gateway

| Method | Path | Auth |
| --- | --- | --- |
| Any allowed endpoint method | `/gateway/:endpointId/*relativePath` | `X-FlowGate-Key` |

The caller supplies only an endpoint ID and relative path. The upstream destination always comes from that endpoint’s stored configuration. Example:

```powershell
Invoke-RestMethod -Method Post `
  -Uri "http://localhost:5000/api/v1/gateway/ENDPOINT_ID/orders?expand=true" `
  -Headers @{ "X-FlowGate-Key" = "ONE_TIME_GATEWAY_KEY" } `
  -ContentType "application/json" `
  -Body '{"amount":12}'
```

The gateway forwards method, relative path, query, and raw body. It strips caller authorization, cookies, gateway credentials, hop-by-hop and forwarding headers. It returns upstream status/body within the 10 MiB response limit, filters response headers, and rejects all redirects. Request bodies are capped at 1 MiB and upstream calls time out at 10 seconds.

Rate-limit responses are HTTP 429 with `Retry-After`, `X-RateLimit-Limit`, and `X-RateLimit-Remaining`. Open circuits return HTTP 503 and `Retry-After`.

## Logs and analytics

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/logs?page=1&pageSize=50` | Paginated request records |
| GET | `/logs/:id` | One sanitized record |
| GET | `/analytics/overview?from=<ISO>&to=<ISO>` | Request totals, success rate, average latency, volume, endpoint usage, breaker distribution |

Log filters: `endpointId`, `method`, `statusCode`, `outcome`, `search`, `from`, `to`. Time windows are limited to the 30-day retained log period. Analytics windows are limited to 180 days. Request records contain no headers, credentials, query values, or bodies.

## Outcomes and meanings

Gateway telemetry records `success`, `upstream_error`, `timeout`, `rate_limited`, `circuit_open`, and `gateway_error`. Success is based on actual forwarded responses; analytics do not use fabricated values. Average latency is reported from sums/counts. No percentile metric is exposed.
