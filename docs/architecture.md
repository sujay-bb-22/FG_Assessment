# Architecture

FlowGate is a modular monolith with one Node.js API process and a React/Vite client. The API owns authentication, endpoint configuration, gateway policy, persistence, and analytics; the client communicates with it over HTTP.

```mermaid
flowchart LR
  Browser[React dashboard] -->|HTTP /api| Express[Express API]
  Express --> Auth[Authentication and authorization]
  Express --> Features[Feature routes and services]
  Features --> Mongo[(MongoDB)]
  Features --> Policies[Gateway, rate limit, breaker]
  Policies --> Upstream[Registered upstream only]
```

## Current component responsibilities

- `server/src/index.js`: connects the database before listening and closes HTTP/database connections on shutdown.
- `server/src/app.js`: security and request middleware, health endpoints, and common error/404 responses.
- `server/src/config`: validated runtime settings, Pino logger, and Mongoose lifecycle.
- `client/src`: React entry point and initial application shell.

## Request lifecycle

The foundation currently handles CORS/security headers, request logging, JSON parsing, and health routes. The intended gateway lifecycle is request ID, endpoint/key lookup, method/path validation, rate limit, breaker admission, upstream destination checks, forwarding, safe response, and telemetry persistence.

## Data and scaling

MongoDB is the durable source for administrators, endpoint configuration, request logs, and analytics. The initial rate limiter and circuit breaker will use process memory. Their state resets on restart and is not shared across API instances; multi-instance enforcement requires shared state such as Redis.
