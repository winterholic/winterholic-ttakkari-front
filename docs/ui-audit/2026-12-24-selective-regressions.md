# Selective UI regression audit — 2026-12-24 KST

Base: `c854148a18bc272b947022e0b4ec795d3719ba9f`. User explicitly requested checking only the screens that regressed, not a broad redesign. Existing mobile tab behavior and tool-specific UX remain; no service/backend/auth or production data changes.

Production-build browser comparisons used synthetic fixture API and existing fonts, same viewport/theme/content. No actual user data. Paired images retained for review.

## Confirmed problems and targeted fixes

- Failed runs (390 light): review showed an 84px gap between filter and list, weak failure emphasis, and each retry occupied its own row with only 32px visible height (existing coarse-pointer expanded hit area retained). Candidate moves first list from y202 to y186, combines date/retry, visually 44px retry, and reduces five-row height by 96px. Retains error text, source title/link, desktop layout and real actions. 320 dark and 1440 dark verified, exact document widths with zero page errors.
- Research result analysis (390 light): first sticky configuration column broke monospaced parameter values (e.g. flash_attn=off and cache_type_k=f16) over five fragments at 120px width. Candidate parses only canonical simple labels, renders readable parameter segments with safe wrap after equals; keeps exact label and complex/user labels literal, existing baseline indicator, primary metric and same 120px sticky width. First row approx 123→92px. Actual 320 dark scrolled table verified q8_0/q4_0 intact, six configurations, 320 doc width and no errors; intentional horizontal metric scrolling preserved. Existing Research library already had clean one-line tabs and 44px actions on tested mobile view, left unchanged.

## Verification
- Full final Vite/PWA build PASS (187 entries, 4297.89 KiB).
- UI lint unchanged baseline, CSS asset order and layout route coverage PASS.
- Synthetic 390 light failed-runs browser contract PASS, five rows/no overflow.
- Focused FailedTasksPage unit 2/2 PASS on slow-host 30s test runner allowance (initial 5s timeout also affected baseline; no assertion changed), ConfigurationLabel 5/5 PASS.
- Whole-project tsc -b and full CI are pending; no all-green claim. Native iPhone/owner design approval and live production NOT_RUN.
- No blanket palette, card/grid styling, feature or global layout changes. Only these two reproduced regressions are in scope. Production unchanged until review.
