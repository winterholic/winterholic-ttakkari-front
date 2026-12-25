# TTakkari selective UI audit — round 2
Base PR #3 6305a0ed1fa696bfa24532ed3aca185b6fce5386. Seven prior app/test files verified byte-matching PR head. Historical comparison 19d802db93c1e2ed53e04456c752c6a4ca420d2f production bundle built with same lockfile and current synthetic API fixture, with public local fonts replayed. No backend or private information accessed.
## Review scope
- Current 390 light: Projects list, project overview, WBS tree, Kanban, account management, empty chat home, usage dialog. All seven loaded with zero page errors.
- Matched historical 390 light: Projects list, overview, WBS, account management, chat home, usage. Modern account and home designs improve truncation and visual noise. WBS nearly unchanged. Modern project overview has intentional AI-native goals and evidence replacing old dashboard (old statistics still available as detailed stats), so don't revert. All these screens preserved.
- Current 1440 dark account management reviewed; other desktop captures not completed (usage screenshot timed out during shared-host contention). No broad redesign or unsupported visual claim.
## Actual targeted usage improvement
Old and current usage screenshots nearly identical, proving issue predates redesign. Current shared personal/work active account repeats identical tile + quota twice; every usage-card refresh/status row is detached below engine/plan. Shared-account summaries merge only when active account IDs are identical; both modes explicitly labelled, separate list sections/order/actions and quota semantics retained. Distinct IDs/quotas remain separate even when display names match. Mobile-only card head grid preserves full name, aligns rank+name and engine/plan+refresh/status, keeps visible 44px refresh target.
Matched 390 light production screenshots:
- Equal active account: two summaries -> one, first usage card y431.4 ->319.2, first card height 261.8 ->232.8, first head 101 ->72, second card y701.1 ->559.9; now second 15% quota visible before fold.
- Distinct active accounts: personal Claude 38%, work Codex 15% unchanged; both 104.2px summary tiles retained; first card height 261.8 ->232.8, head 101 ->72. All four browser snapshots have exact document width 390 and zero page errors.
- Full usage suite 39/39 PASS (two test files including new equal/different account assertions). Earlier timing failure in host loading state was not a logic regression; observed cached-value fixture and explicit query wait on new tests, no existing assertion weakened.
- Candidate Vite client build and PWA generation passed (3171 modules,187 precache entries), before separate Research aria-label CI fix.
## Separate PR #3 CI correction
Exact Frontend quality run 51590533446 job 159454487993: lint, typecheck, production build and CSS order passed; one Research existing delta-contract test failed (2032 passed). New formatted label split changed accessible row name. Restored exact original label + existing baseline/ablation status on row header; existing row-name/delta assertions unchanged, added exact rowheader assertion. Focused original failing test passed 1/1. Separate ci-fix/ contains full two files and receipt; root may apply independently. No remote writes.


CI correction: exact prior Research accessible row-name unit regression (Frontend quality, 2032 pass/1 fail) addressed by preserving rowheader accessible name and status. Exact originally failing test passed unchanged; additional exact-name assertion added. Browser quality initial PR passed. Current final branch still needs exact-head CI.
