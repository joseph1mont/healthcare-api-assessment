# Healthcare API Assessment

TypeScript / Node.js solution for the DemoMed Healthcare API assessment. It fetches paginated patient records with retry/backoff handling for rate limits (`429`) and intermittent server errors (`500`/`503`), computes risk scores for blood pressure, temperature, and age, and generates alert lists for submission.

## Quick Start

```bash
npm install
cp .env.example .env   # Set your actual ASSESSMENT_API_KEY
npm test
npm run typecheck
npm start              # Dry run (prints submission JSON)
npm run submit         # POST results to /api/submit-assessment
```

## Project Structure

- `src/client.ts` — Resilient HTTP client with `x-api-key` auth, pagination, `Retry-After` handling, and exponential backoff with jitter.
- `src/scorer.ts` — Pure scoring functions (`scoreBloodPressure`, `scoreTemperature`, `scoreAge`, `evaluatePatient`) with strict numeric parsing and boundary enforcement.
- `src/analyze.ts` — Aggregates per-patient evaluations into deduplicated alert lists (`high_risk_patients`, `fever_patients`, `data_quality_issues`).
- `src/index.ts` — CLI entrypoint supporting dry runs and live submission.
- `tests/scorer.test.ts` — Unit tests for scoring boundaries, mismatched BP stages, invalid/missing values, and alert list generation.
- `tests/client.test.ts` — Unit tests for pagination and mocked `429`/`503` retries.

## How I verified this

- **Checked by hand:** Walked through sample records and boundary cases manually—verifying blood pressure stage precedence (e.g., normal systolic with Stage 2 diastolic), exact inclusive/exclusive cutoffs for BP (`120`, `130`, `140`, `80`, `90`), temperature (`99.5`, `99.6`, `101.0`), and age (`39`, `40`, `65`, `66`), and ensuring malformed fields score `0` while still flagging `data_quality_issues`.
- **Edge cases deliberately tried:** Tested partial blood pressure strings (`"150/"`, `"/90"`), non-numeric strings (`"INVALID"`, `"N/A"`, `"TEMP_ERROR"`, `"fifty-three"`, `"unknown"`), `null`/`undefined`/empty values, duplicate patient IDs across alert lists, and simulated `429`/`503` responses followed by multi-page pagination in `tests/client.test.ts`.
- **What I would test next with more time:** Add integration tests against a local mock HTTP server testing `Retry-After` HTTP-date headers, malformed/partial JSON payloads on mid-stream pages, and idempotent re-submission handling across all 3 assessment attempts.

## AI usage

- **Tools used:** Used an AI assistant to scaffold the TypeScript project structure, draft retry/backoff and scoring logic, and generate initial unit test cases.
- **What I changed and how I noticed:** During review of numeric parsing and boundary logic, I ensured string-to-number conversion rejects empty/whitespace strings and booleans rather than coercing them to `0`, and verified that `hasFever` (`>= 99.6°F`) is evaluated independently from risk point brackets (`99.6–100.9°F` vs. `>= 101.0°F`) so low-grade and high-grade fevers both appear in `fever_patients`. I confirmed behavior through unit tests covering each boundary and malformed input case.