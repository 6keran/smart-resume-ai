# Playwright end-to-end tests

`npm run test:e2e` runs the complete Chromium suite at 375×812, 390×844, 768×1024, and 1440×900. `npm run test:e2e:public` runs public-route and responsive checks, and `npm run test:e2e:smoke` runs the desktop launch check.

Set `TEST_DATABASE_URL` in your shell to a disposable loopback PostgreSQL database with permission to create schemas. Each run creates its own schema, initializes it, and starts Next against it. The wrapper removes the schema and temporary browser auth state when Playwright exits.

Global setup registers a test identity using generated credentials. To use repeatable credentials, export both `E2E_TEST_EMAIL` and `E2E_TEST_PASSWORD`.

Gemini is disabled in normal E2E runs. Chat and AI-backed workflows then use their real deterministic fallback implementations. To run the live Gemini browser checks, set `E2E_LIVE_GEMINI=1` and provide a key through `E2E_GEMINI_API_KEY` or the existing local Next environment (`GEMINI_API_KEY` / `GOOGLE_API_KEY` in `.env.local`), then run `npm run test:e2e -- e2e/gemini-live.spec.ts --project=desktop-1440x900`. The runner passes the key only to the local Next test server, never prints it, and records redacted provider model/status telemetry in `test-results/diagnostics`.

Screenshots and browser diagnostics are written under `test-results/screenshots` and `test-results/diagnostics`; Playwright traces, videos, failure screenshots, and the HTML report are under `test-results/playwright` and `test-results/report`. Workflow fixtures are labeled as test-only and exist only in the isolated database.
