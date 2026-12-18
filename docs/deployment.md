# Deployment readiness

FlowGate has a production client build and environment-based server startup, but it has not been deployed. Hosting accounts and public-domain choices are outside this repository and were not created as part of implementation.

## Required production settings

Backend:

- `NODE_ENV=production`
- `PORT` supplied by the platform
- `MONGODB_URI` for a restricted MongoDB Atlas database
- A unique, randomly generated `JWT_SECRET` (minimum 32 characters; do not use the example)
- `JWT_EXPIRES_IN` such as `15m` or `1d`
- `CLIENT_ORIGIN` set to the exact HTTPS frontend origin
- `LOG_LEVEL=info` or a stricter level

Frontend build:

- `VITE_API_BASE_URL=https://<backend-domain>/api/v1`

Keep backend variables out of Vite variables. Only `VITE_API_BASE_URL` is intended for the browser.

## Release checks

1. Configure MongoDB network access for the backend host and a non-production test database for E2E.
2. Set one backend instance; rate limiting, breaker, and login-attempt state is process-local.
3. Configure the exact frontend origin in `CLIENT_ORIGIN` and build the client with its HTTPS API base URL.
4. Run `npm test`, `npm run build`, and `npm audit` in root, server, and client package directories.
5. Verify the backend liveness and readiness endpoints after deployment:
   - `/api/v1/health/live` — confirms that the application process is running.
   - `/api/v1/health/ready` — confirms that the application and its required dependencies are ready to serve requests.
6. Run the controlled-upstream gateway workflow in a staging environment before enabling public traffic.

No platform-specific deployment manifests are included because no hosting provider or account has been selected. Do not publish a public gateway endpoint until staging SSRF and deployment checks pass.
