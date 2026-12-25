# GitHub Actions job log navigation regression review (2026-12-25)

Base commit: `1d4032a0ce1d8eeb68881aaf9cf556bd5f04ed3c`; tree: `2e2cce30876d9105b194c24d4ff248780534c4b6`. All 1,147 original tree blobs matched the reconstructed baseline before this change. Only synthetic test fixtures used, not real GitHub logs.

## Reproduced and repaired

- The server may cap a log window at 256 KiB before its 2,000-line limit; the old previous button always subtracted 2,000 and skipped previously visited windows. A fixture reproduces a 300-line cap: 1 → 301 → 601 → previous unexpectedly jumped to 1. The candidate records actual window starts on forward navigation in bounded, job/account-scoped browser history state; previous pops the actual start. Directly opened links lack known prior window history, so the fallback is explicitly called an earlier-line position, not an exact previous window.
- An empty window greater than a positive reported total previously misrepresented the log as empty. The candidate explicitly reports the selected line is out of range and offers a first-line recovery action.

## Verification receipt

- Exact baseline component with new targeted test assertions: 2/2 expected failures (incorrect earlier URL and missing stale-window notice).
- Candidate real product React router / Vitest suite: 19/19 PASS, including cap navigation, stale recovery, direct link fallback and 16 existing tests.
- Targeted ESLint: PASS. UI lint: PASS, 20 existing violations, unchanged baseline.
- CSS order checker: NOT RUN (requires built dist/index.html); no CSS changes.
- Full candidate build / live browser / deployment: NOT RUN in this handoff. No remote writes or production data access.

Commands: `node node_modules/vitest/vitest.mjs run src/features/github/actions/ActionsPages.test.tsx --maxWorkers=1 --testTimeout=15000`; `node node_modules/eslint/bin/eslint.js src/features/github/actions/JobLogPage.tsx src/features/github/actions/ActionsPages.test.tsx`; `node scripts/ui-lint.mjs`.
