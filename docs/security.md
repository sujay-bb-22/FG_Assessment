# Security model

## Threat boundaries

FlowGate accepts administrator credentials and gateway keys, stores registered upstream destinations, and makes outbound requests on behalf of callers. The core risks are credential exposure, cross-user access, uncontrolled outbound requests, unsafe forwarding, resource exhaustion, and misleading telemetry.

## Identity and ownership

- Passwords use bcryptjs with cost 12; password hashes are hidden from default model selection and JSON serialization.
- JWTs use HS256, a required private secret of at least 32 characters, the `flowgate` issuer, the dashboard audience, and a configurable 15-minute default expiry.
- Protected controllers query with the authenticated owner ID. Endpoint logs, analytics, health, mutation, and deletion all use owner-scoped filters.
- Gateway keys contain 256 random bits. Only their SHA-256 digests are stored and comparisons use `timingSafeEqual`. A rotated key replaces the previous digest immediately.
- Browser tokens live in memory, not localStorage, and are cleared on logout or a rejected session.
- Login and registration attempts share a process-local limit of 10 requests per IP per minute.

## SSRF and gateway transport

- Production upstream URLs must be HTTPS and cannot contain user info, query strings, or fragments.
- DNS is resolved for endpoint creation and every gateway request. Every A/AAAA answer must be public unicast; loopback, private, link-local, multicast, reserved, unspecified, carrier-grade NAT, documentation, and IPv4-mapped IPv6 ranges are rejected.
- The connection uses one validated DNS address through a custom `lookup` callback, while the request URL hostname remains intact for TLS SNI and certificate verification.
- Redirects are never followed. Callers cannot submit an upstream URL.
- Relative paths reject traversal, encoded slash/backslash, control characters, malformed encoding, and nested-encoding traversal.
- Requests and responses use explicit size caps and a 10-second upstream timeout. Caller headers are allowlisted; authorization, cookies, gateway keys, host, and forwarding headers are not forwarded. Response headers use a separate allowlist and omit `Set-Cookie` and `Location`.

`NODE_ENV=test` permits loopback HTTP only for the automated controlled upstream. Production mode does not enable that exception.

## Logging and data retention

Pino HTTP request records contain generated request ID, method, query-free path, remote address, and response status. Headers, bodies, and query values are excluded. Gateway `RequestLog` rows store sanitized path and outcome metadata only, with a 30-day TTL. `EndpointMetric` uses one UTC minute bucket per endpoint and expires after 180 days. Telemetry persistence errors are logged without error messages or request content and do not replace an upstream response.

## Traffic controls and operations

Token buckets, breaker state, and login attempt counters are process-local. State resets on restart and is not shared between backend instances. Deploy one API instance until shared state is implemented. Request size is limited to 1 MiB, upstream response size to 10 MiB, and JSON API body parsing to 1 MiB. Helmet is enabled, CORS is restricted to `CLIENT_ORIGIN`, and production errors omit stacks and internal details.

## Remaining operational requirements

Use HTTPS at the public frontend/API boundary, a private randomly generated `JWT_SECRET`, restricted MongoDB network access, and a single backend instance. The repository has not been publicly deployed or penetration-tested. The registered upstream service is trusted to supply application-level authorization; FlowGate does not yet store separate upstream credentials.
