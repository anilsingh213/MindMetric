# MindMetric — Production Readiness (Phase 6)

This phase adds production guardrails and automated checks. It does not claim a live penetration test, load test, or hosted deployment verification.

## Automated quality gates

- Backend syntax checks and Node test suite run in the backend workflow.
- API smoke/E2E tests start the Express app on an ephemeral port and exercise liveness, readiness, malformed JSON, 404 responses, correlation IDs and protected metrics.
- Playwright browser tests cover landing-page load, guest entry, Insights/Game Zone navigation and mobile viewport overflow.
- axe-core runs WCAG 2.1 A/AA scans on the landing page and guest dashboard. CI currently blocks critical violations; review the attached axe reports for serious/moderate findings as well.
- A frontend asset size budget reports raw and gzip sizes and fails when configured limits are exceeded.

## Health and monitoring

- `GET /api/health/live`: liveness probe; does not depend on MongoDB.
- `GET /api/health/ready`: readiness probe; returns 503 until MongoDB is connected.
- `GET /api/health`: backward-compatible basic health response.
- `GET /api/metrics`: process and aggregate request metrics. It returns 404 unless `METRICS_TOKEN` is configured and the caller sends `Authorization: Bearer <token>`.
- Every API response includes `X-Request-Id`; structured warning/error logs include that ID, method, status and duration only. Request bodies, cookies, query strings, journal content and user identifiers are not logged.
- Render captures application stdout/stderr. Configure an external uptime monitor to check `/api/health/live`; use `/api/health/ready` for readiness checks after database configuration.
- Keep the metrics token private. Do not expose it in frontend JavaScript.

## Performance and scaling

- API responses larger than 1 KB are gzip-compressed when the client supports it.
- MongoDB pool size is configurable with `DB_MAX_POOL_SIZE` (5–50, default 10).
- The service remains stateless at the application tier; uploaded profile images live in MongoDB Atlas rather than ephemeral instance storage.
- Before running multiple backend instances or significant traffic, move express-rate-limit from its per-process memory store to a shared Redis-compatible store, verify MongoDB Atlas connection limits, and use a shared cache/queue only where measured load requires it. These shared services are not provisioned by this repository change.
- Set hosting autoscaling only after load tests establish CPU, memory, response-time and database-pool baselines.

## Security review checklist

- Keep `JWT_SECRET`, `MONGODB_URI`, `AI_API_KEY`, `RESEND_API_KEY` and `METRICS_TOKEN` in Render Environment / secret storage only.
- Use exact `CLIENT_ORIGIN` values, HTTPS, secure cookies and a unique 32+ character JWT secret in production.
- CSRF double-submit protection, auth rate limits, password hashing, output validation, request-body limits, Helmet headers and privacy-safe logs are retained.
- Review Render logs for repeated 4xx/5xx and slow-request events using the correlation ID.
- Run dependency vulnerability checks and rotate any credential suspected of exposure.
- Do not treat wellness reports as diagnosis or clinical scores.

## Accessibility review checklist

- Keyboard skip links and visible focus indicators are provided for the landing and app content.
- Respect reduced-motion preferences.
- Playwright + axe-core scans the landing page and guest dashboard on every relevant CI run.
- Before public launch, manually test all authenticated pages, forms, modals, game controls and mobile navigation with keyboard-only operation and a screen reader. The automated axe scan does not certify the entire application.

## Deployment verification still required

1. Set Render environment variables, including `TRUST_PROXY=1`, a private `METRICS_TOKEN`, and a sensible `DB_MAX_POOL_SIZE`.
2. Set Render health check path to `/api/health/live`.
3. Wait for GitHub Actions and Render deploy to finish.
4. Verify `/api/health/live` returns 200 and `/api/health/ready` returns 200 after Atlas connects.
5. Exercise registration/login, check-in, journal, export, account deletion and AI consent with a dedicated test account.
6. Run a real load test and a full authenticated accessibility/security review before representing the service as production-certified.

## Known operational limits

- Rate limiting is currently process-local; shared storage is required before horizontal scaling.
- Metrics are aggregate process counters, not a replacement for a managed APM/error-tracking service.
- Browser E2E currently tests the public landing and guest navigation. Authenticated flows require a separately provisioned disposable test backend/database and secrets.
- This work does not certify legal/privacy compliance or replace an independent penetration test.
