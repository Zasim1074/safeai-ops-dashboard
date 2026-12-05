# ServicePulse — operations dashboard

A small Next.js dashboard for the supplied SafeAI 30-day service usage dataset. It is intended to help an operations lead see demand, reliability and spend, then investigate an affected service.

## Run locally

Requires Node.js 20.9+ and npm. From this directory, run one command:

```sh
npm ci && npm run dev
```

Open http://localhost:3000. No external services, credentials or environment variables are needed. Use `npm test` for the data-handling tests and `npm run build` to check a production build.

## Design

- `app/api/usage/route.js` exposes `GET /api/usage`, with optional `service`, `from`, `to` (inclusive ISO dates) and `q` (service/region) filters.
- `lib/usage.mjs` contains pure normalization, aggregation and regression detection functions; the frontend consumes API results rather than independently recomputing metrics.
- Three KPIs show observed requests, request-weighted error rate, and known spend. Missing costs are not treated as zero. Average daily p95 is explicitly not a global p95.
- The action center compares the latest seven selected dates against the preceding seven, with five observed dates per window minimum. A regression is flagged if the error rate rises by at least 0.2 percentage points and 25% relative. This is a transparent heuristic, not a statistically validated alert policy.

## Data handling

The original 241 rows are preserved. One exact duplicate is removed. Case is normalized; two conflicting observations for payments-api on October 19 are quarantined, rather than silently guessing that one belongs to web-gateway. Both services therefore have a gap that day. Two missing latency values and one negative cost are excluded from their respective aggregates, while retaining traffic counts. 238 records remain across eight services. Missing observations are not imputed, and completeness notices appear on the dashboard.

## Verification

`npm test` passed all eight tests, including October 19 coverage (six of eight services), the missing payments-api observation that day, and a valid zero-request observation. `npm run build` completed successfully.

## With more time

Introduce a documented data contract and an upstream reconciliation workflow for ambiguous or missing records, so the operations team can resolve them without guessing. Add browser-level tests and accessibility checks.

## AI assistance

The original implementation was initially created with ChatGPT via terminal assistance. Codex was subsequently used for independent review, re-running tests, and this targeted refinement.
