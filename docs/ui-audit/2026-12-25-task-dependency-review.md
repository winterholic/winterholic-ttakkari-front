# Selective UI audit — 2026-12-25 KST

Base: merged `7f381fb06f2111270767a8bf129a4824935f842a`, tree `7a3f67f40c99335383897dead80422d2c74b34c1` (identical to verified PR #3 source `aab2b1ffa37ef498f453bbe646bcdc13f3d553f3`). Keep the earlier Failed Runs, account usage and Research accessibility repairs intact. No backend, API contract, authentication, task eligibility or status-transition changes.

## Verified audit

Actual locally built Vite/PWA bundle under synthetic API fixtures, isolated Chromium 158.0.8127.0. Desktop dark (1440×900) and mobile light (390×844) loaded 14 routes each: tasks, notifications, calendar, workspace detail, file transfer, memos, meetings, context library quality/structure, assistant settings, server resources, PMS overview/plan/board. 28/28 loads, no app/page errors or horizontal document/screen overflow. Screenshots reviewed; existing good screens retained. An initial attempt to reach a preview in a different command namespace was refused; recovered by starting preview and browser in the same process environment. Not a production backend, live user data or native-device audit.

Two concrete issues only:

1. **PMS plan dependency explorer:** a noninteractive StatusPill sat in a column flex container with default cross-axis stretch. On identical fixture, the 22px `완료` label inflated to a full 264px pill at 390 and 272.66px at 1440. It looked like a second action inside the actual row button. Scope `align-self: flex-start` only to `.project-dependency__node .pms-pill`; no global badge or row changes. Actual measured candidate 40px on 320/390/1440 in both themes. The entire row still changes selected dependency, titles and statuses remain intact.
2. **Tasks / navigation:** earlier audit explicitly left root-vs-node count mismatch open. With one logical work root containing two running, one queued and one failed sessions, sidebar `진행 중 1` and body `실행 중 2 · 대기 1 · 실패 1` lacked counting units. Label sidebar `진행 중인 일` and body `세션` explicitly; counts and filter/branch logic unchanged. The active section permits wrapping at narrow widths, with no loss of labels. Desktop count remains one logical root and body counts remain 2/1/1.

## Actual regression

`task-dependency-layout.mjs` checks content-sized pills, containment, focus changing via existing dependency button, root/session presentation, exact count fixture and document overflow. Red on original source 390/1440 light: both defects in both widths. Green on candidate 320/390/1440 × light/dark: 6/6 configurations (12 route visits), zero page errors and horizontal overflow. Before/after images retained at matching 390 & 1440 light. Manual repeat command from production preview: `PLAYWRIGHT_CORE=<...>/index.mjs PW_EXECUTABLE_PATH=<...> node scripts/ui-sweep/task-dependency-layout.mjs --url=http://127.0.0.1:5399 --out=<evidence>` (bundled CI browser can use `PW_CHANNEL=bundled`). This is a standalone executable contract, not a claim that existing CI automatically runs it.

Focused unit regression final 48/48 across AppShell, PMS and buildTree. Initial run 47/48 and isolated rerun failed the unchanged MorePage navigation wait; the original exact test passed and the final unchanged candidate suite passed 48/48. Logs retained; no relaxed assertions.

Candidate `vite build` + PWA passed (187 precache entries). Focused ESLint, UI lint (baseline 20 unchanged), CSS link-order check passed. Whole-project TypeScript/build combined locally interrupted before Vite due slow host; current candidate full CI, native iPhone/WebKit and operational deployment remain unverified at this point.
