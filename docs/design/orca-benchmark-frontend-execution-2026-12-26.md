# 따까리 Frontend — Orca 벤치마킹 실행 안내 (2026-12-26)

**정본:** [백엔드 36개 전체 개선 계획](https://github.com/winterholic/winterholic-ttakkari-back/blob/main/docs/design/orca-benchmark-roadmap-2026-12-26.md) (감사 보완 커밋 c42d18201a3def618f3b27af267ad954c13618a9). 반드시 정본의 사용자 의도, 36개 카드, Phase A–E, G1–G6 및 자체 감사까지 읽고 착수한다. 이 문서는 프론트 작업의 진입점이지 별도 백로그가 아니다. Orca로 전환하거나 기존 따까리 UI/제품을 복제·폐기하는 작업이 아니다.

## 기존 구조와 문제

조사 기준 main d4c5b8369c56898e3ad76d9b16f5d2d880ecb771; 최신 main과 진행 중인 PR을 다시 확인한다. 사용자는 계정이 많을 때 사용량 갱신 렉·실패·정보 과부하, 위로 스크롤해도 같은 화면에 붙잡히는 현상, 작업이 끝나기 전에 멈추어 반복 지시해야 하는 문제를 제보했다. 사용자는 직접 업무를 관리하는 것보다 AI가 실행하고 본인은 상태/필요한 판단을 보는 것을 선호한다. 현재 화면 전면 교체보다 정확한 상태 표현과 성능/스크롤/관제 개선을 우선한다.

- AccountsSection.tsx/UsageDialog.tsx: 이미 React Query 캐시, 조건부 폴링, 계정별 조회 및 동일 상태 공유가 있다. 12/24 UI audit의 동일 ID personal/work 요약 병합과 별도 계정 구분, 모바일 44px refresh target, 접근성 수정 보존.
- ChatPage.tsx, features/chat/{RunBlock,RunCard,Messages,runView,MeasuredProse}.tsx/ts, thread.css 및 실제 useThreadFollow 위치: memo, summary/full 지연 로드/스크롤 E2E가 이미 있다. MeasuredProse는 제품/정규 CI 기본이 아닌 실험. 최신 브랜치에서 상태 확인.
- OrchestrationFlow.tsx, features/orchestrator/GoalSummaryBar.tsx, PMS/WbsPage 및 features/pms, shell/groupSessions: 기존 프로젝트/작업/세션 정보 정본을 사용. 새로운 PMS/Bots UI 만들지 않는다.
- API는 backend docs/api-contract.md 및 src/api/types.ts 등 실제 타입이 기준. old API/new UI 및 new API/old UI 혼용을 확인한다.

## 작업 패키지 및 카드 매핑

| 패키지 | 전체 계획 ID | 프론트 구현 경계 / 협업 |
|---|---|---|
| A 계정/사용량 | 01–08 | 01–03/05는 backend 보안 로직 자체가 아니라 정확한 상태·조치·오류 노출. 04/06/07/08 인증과 quota 구분, capability 기반 메뉴, 타임라인, cached list 및 계정별 narrow refresh. |
| B 실행/복구 | 09–16,33 | Task와 Run/Attempt 구분, 자동 대기/복구/unknown/사용자 취소 상태, evidence/next retry 표시. Journal cursor/replay/receipt와 함께 API contract; 느린 UI가 실행을 막지 않도록. |
| C 채팅 성능/관제 | 17–24 | scroll/virtualization, inbox, child tasks, unified search, delta cache, grouping, mobile. 핵심 프론트 묶음. |
| D 인계/작업 환경 | 25–28,31–32 | handoff summary+원본 근거, opt-in 외부 세션 출처, compaction 상태, fork preview/권한, repo별 PR/CI 및 workspace 소유권. |
| E 개발 피드백/확장 | 29–30,34–36 | DOM/스크린샷 피드백, diff anchor/batch review, host capability/unknown, webhook receipt/오류 및 engine capability. |

### C1 — 스크롤 및 가상화 (17–18)

1. 기존 12개 E2E 및 perf.mjs를 동일 환경에서 실행해 baseline 확보. 위로 스크롤할 때 반동/이전 메시지 불변 문제를 실제 사용자 입력으로 재현. content-visibility/현행/virtualized 후보를 비교하고 개선 없는 복잡성 추가는 피한다.
2. TanStack virtual 등 도입 시 stable row key, estimate/measure, width/font/markdown/image height invalidation, overscan, retired measurements, fallback anchor를 적용. 가상화와 follow intent 책임 분리. Orca 참고 경로는 정본 17/18에 SHA 고정되어 있다.
3. 명시적 follow(최신 메시지 추적)와 parked reader(과거 읽기)를 구분. geometry만으로 자동 추적에 복귀시키지 않는다. prepend/rekey/collapse/stream/viewport resize 시 top visible key+offset 복구, 사라진 row는 다음 살아 있는 row 사용. 자동 스크롤과 trusted user gesture를 구분한다.
4. 코드 블록 복사, 텍스트 선택, 검색 결과 reveal, 탭 포커스, 펼침, 접근성, 최신 메시지 이동과 새 메시지 표시를 보존. 가상화 때문에 메시지를 찾거나 읽지 못하면 fallback 제공.
5. 완료 증거: 기존 scroll E2E 12개, 50/250/500 Run summary/full 각각 측정, 동일 조건에서 DOM/long task/frame latency/메모리 개선. 안정화 후 anchor 오차 ±2px 목표 유지. 실제 iPhone Safari/PWA의 touch, keyboard, 상하 빠른 이동 재현과 해결 확인; 에뮬레이션만으로 완료 금지.

### C2 — 관제, 내부 작업, 탐색, 그룹화 (19–21,23–24)

기존 sidebar/알림/OrchestrationFlow/PMS의 데이터에서 Activity Center projection을 만든다. 화면 첫 단계는 전체 실행 중/자동 대기/복구/사용자 판단 필요, 그 아래 실제 사용자 판단 필요를 우선 노출하고 다음 단계에서 자동 처리 중과 완료 내역을 보여준다. 프로젝트·scope·engine·status 필터와 session deep link, 시간/이유/next action/next retry를 표시. 읽음 처리와 해결/승인/취소를 섞지 않는다. quota 대기는 알림 폭탄이 아니라 자동 대기이며, 승인 필요/실기기/확정적 blocker만 사용자 개입에 포함한다.

자체 Worker와 공급자 내부 subagent/background tool을 구분하고 이벤트 근거가 있는 경우만 상태 및 개별 cancel 표시. tool call/result와 반복 로그는 접되 active error 및 pending approval 숨김 금지; 전체 원문 접근 보존. 통합 대화 탐색은 기존 세션 ID/검색/프로젝트 관계를 사용하고 pagination 및 원문 lazy load. 외부 세션은 D 단계 opt-in 정책 이후 추가. 모바일에서 context를 유지하고 주요 터치 영역 44px, safe-area, 실제 keyboard, 가로 overflow 0, light/dark, screen reader를 검증.

### C3 — 증분 상태 및 계정 최적화 (08,12,16,22)

Backend에서 제공하는 snapshot/cursor/revision을 사용해 immutable narrow cache update. 이전 fetch가 최신 event를 덮지 않도록 revision 검증. reconnect/gap 시 snapshot 또는 backfill, 저빈도 복구 폴링 유지. hidden tab/inactive route에서 불필요한 조회 중지, 기존 계정별 single-flight와 수동 갱신의 충돌 방지. 한 계정 실패가 다른 카드 렌더나 액션을 막지 않음. 상태 DTO는 auth evidence, quota freshness, execution eligibility 별도. unknown/stale/permission 오류를 정상/로그아웃으로 오표시하지 않음. 동일 account ID의 personal/work summary만 합칠 수 있다. 다른 계정은 표시 이름이 같아도 합치지 않는다.

성능 증거: 1/10/30/100 계정 합성 workload, 여러 동시 Run, refresh/collector 경합, offline/reconnect, tab 변경. network requests, backend provider calls, render counts, DOM, long tasks를 동일 workload로 비교. 상태/완료 증거 이벤트는 보존하고 cosmetic log만 요약/접기. 전부 websocket으로 전환하지 않는다.

## API/UI 계약 및 회귀

- backend의 기존 상태/reason/revision/receipt를 우선하며 UI가 독자적으로 auth/완료/실패를 판정하지 않는다. unknown/supported/unsupported를 정확히 표현하고 오래된 API에 대한 fallback 마련. schema 필드/enum 변경은 backend와 합의.
- fixture: 정상/실패/부분 데이터/stale/401/429/permission/unknown/unsupported, 복수 계정 scope, duplicate/out-of-order events, old/new versions, user cancel, worker/CI wait/recovery, 외부 호스트 연결 불명. 실제 credential·회사 데이터 금지.
- 사용자 조치 UI는 이유와 원래 세션/작업 링크, 안전한 다음 행동, 재확인 여부를 노출. 계정 변경, 복원, PR 게시/merge, 외부 작업 취소는 기존 권한·승인 경계를 따른다.
- Design Mode는 기존 browser/remote 기능을 활용해 selector/bounds/viewport/style/screenshot 및 사용자 설명을 배치로 전달. 인증 입력/민감 정보 마스킹, source mapping 불명은 명시. Git Diff anchor는 repo/base/head/path/line/side/context로 식별하고 stale head 재확인. 체크포인트 복원은 사용자 파일·dirty worktree를 보호하며 preview/승인 없이 덮어쓰지 않는다.
- 디자인 시스템 및 기존 화면별 접근성 계약 유지. 실제 화면 문제를 해결하는 변경만 수행하고 일괄 스타일 개편·새 디자인 시스템을 추가하지 않는다.

## 검증 명령 및 증거

현행 README 및 CI를 기준으로 확인하고 아래 명령을 실행한다.

```sh
pnpm install --frozen-lockfile
pnpm lint
TTAKKARI_NO_ENV_FILE=1 pnpm build
TTAKKARI_NO_ENV_FILE=1 pnpm test --run --maxWorkers=2
```

Browser quality 및 [chat scroll E2E README](../../scripts/e2e/chat-scroll/README.md) 명령을 사용. 기존 12 scenarios의 trusted input, 원인 동작 assertion, ±2px 기준 삭제/완화 금지. 50/250/500 Run summary/full 분리, Chromium/WebKit, iPhone 실기기, 390/1440px light/dark, page error/overflow/a11y. [12/24 audit](../ui-audit/2026-12-24-usage-and-accessibility.md)의 기존 통과 내용 보존 및 재검증. synthetic과 실제 데이터/장비를 분리하고 before/after trace, screenshot(비밀 제거), test count/exit code/CI SHA를 보존한다. 자체 검증 증거는 backend 정본의 카드 ID로 연결하고 front docs/ui-audit 또는 docs/verification에 기록한다.

일반 수정은 큰 단위로 묶어 자율 진행하며, 실제 blocker일 때만 사용자에게 필요한 판단을 요청한다. backend와 front의 동시에 바뀌는 계약은 단일 통합 담당자가 조율하고 backend 먼저 배포하되 기존 운영 실행을 무단 중단하지 않는다. 이 문서를 작성한 시점에는 구현 및 실기기/CI 검증을 실행하지 않았다.
