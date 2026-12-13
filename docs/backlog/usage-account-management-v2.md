# Usage & Account Management V2 — Front
2026-12-13 · 진행 중
백엔드 전체 계획: https://github.com/winterholic/winterholic-ttakkari-back/blob/usage-account-v2/docs/backlog/usage-account-management-v2.md

- [x] F01 코드/테스트 작성: Codex·Antigravity 자동 관리 상세 기본 접힘, 개인/업무 occurrence별 단일 펼침, 선택한 계정만 subscriptionState 조회 및 마운트, 숨은 탭의 주기 조회 중지, 카드 간격 축소. 기존 수동 갱신/활성화/크레딧 및 모델별 한도 유지.
- [x] F02 코드/테스트 작성: V2 cached snapshot API + async refresh 예약. V2에서는 자동 live GET fanout 제거, 단일 30초/갱신 중 5초 조회, 전체 수동 갱신 1개 POST, 구버전 404 폴백 유지. 숨은 탭 자동 조회 중지.
- [x] F03 코드/테스트 작성: V2 공급자 그룹·검색·개인/회사 모드·상태 요약 필터, 비활성 기본 숨김, 우선순위/잔여량/초기화 정렬은 보기 전용.
- [x] F04 코드/테스트 작성: V2 compact rows, 한 계정 선택 상세 패널 (넓은 화면 우측, 좁은 화면 목록 위), 상세 모델 한도/크레딧/설정 지연 마운트. 기존 Dialog 정책상 nested drawer/sheet 미도입. 미관측·stale·인증 실패 구분.
- [x] F05 코드/테스트 작성: 수집 상태 진단, 마지막 시도/성공/다음 예정/연속 실패/소요 시간/재시도 제한, 2h/24h 갱신 지연 요약 및 문제 계정 필터. 진단 값은 실제 관측과 분리. 구버전 필드 누락 호환.
- [ ] F06: 렌더 횟수·API 요청 수·초기 표시 p95 비교, 20계정 fixture, 개인/업무 중복 및 모바일 접근성, Qwen 탭·기존 제어 회귀.
F01은 실행 검증 전. 나머지 단계에서 자동 사용량 수집을 확인하기 전 live account query 자체는 제거하지 않는다. 기존 상태 및 설정을 삭제하지 않는다.

2026-12-13 F02: modern snapshot GET does not initiate external reads; accepted request is marked pending, not a measurement. Selected manual refresh and bulk refresh both enqueue; legacy Codex refresh behavior remains only for old servers. V2 account availability summary excludes stale, error and missing observations. Test execution pending. Snapshot API is on the companion backend branch; no main merge or deployment yet.

2026-12-13 F03/F04: V2 snapshot servers use the compact view; legacy server UI remains unchanged during migration. All account controls retained in detail; explicit reset-credit/activation unchanged. Status counts are per selected pool; work accounts not duplicated. Sort only within provider groups. Browser/mobile validation and full CI pending.

CI follow-up: d43df8e typecheck/build and 201 test files passed (2 skipped), lint failed on synchronous setState in close effect. Removed that state effect and reset via explicit dialog close; new compact UI verification pending. Detail navigation closes dialog and narrow containers place detail above list.

2026-12-13 F05: diagnostic section is collapsed by default; no new provider calls or per-account queries. Latest backend health payload is optional. CI and device/soak verification pending.

CI follow-up: e0a22db build/typecheck and 201 test files passed (2 skipped); React refs lint flagged refreshAccount passed through the compact view. Removed parent mutable refresh refs; use explicit per-account query fetch on legacy servers and state/server coalescing on V2. Verification of this correction pending.

2026-12-13 verification: 00fd76d frontend quality passed and Chromium passed; prior WebKit chat S3 failed outside usage modal (retry pending). Added dedicated synthetic 20-account browser smoke at 320/390/1440 widths, initial display time/request counters, filters, detail lazy request, overflow and console error checks, in both browser jobs. Changed desktop split breakpoint to 38rem because lg dialog content cannot reach 45rem. Unit fixture now uses 20 accounts. Browser timings are development fixture timings, not production API p95. Results pending.
