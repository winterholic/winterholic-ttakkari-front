# Usage & Account Management V2 — Front
2026-12-13 · 진행 중
백엔드 전체 계획: https://github.com/winterholic/winterholic-ttakkari-back/blob/usage-account-v2/docs/backlog/usage-account-management-v2.md

- [x] F01 코드/테스트 작성: Codex·Antigravity 자동 관리 상세 기본 접힘, 개인/업무 occurrence별 단일 펼침, 선택한 계정만 subscriptionState 조회 및 마운트, 숨은 탭의 주기 조회 중지, 카드 간격 축소. 기존 수동 갱신/활성화/크레딧 및 모델별 한도 유지.
- [x] F02 코드/테스트 작성: V2 cached snapshot API + async refresh 예약. V2에서는 자동 live GET fanout 제거, 단일 30초/갱신 중 5초 조회, 전체 수동 갱신 1개 POST, 구버전 404 폴백 유지. 숨은 탭 자동 조회 중지.
- [ ] F03: provider/search/pool/status 필터, 비활성 기본 접기, 실제 배정 우선순위와 보기 정렬 분리.
- [ ] F04: compact account rows/table, 선택 계정 상세 drawer 또는 좁은 화면 sheet, 모델별 한도/크레딧/정확한 reset/설정/진단 분리. 데이터 미관측·stale·인증 실패 구분, 0% 합성 금지.
- [ ] F05: 관측 시각/마지막 시도/다음 예정과 일괄 수집 상태, 오류 계정 모아보기.
- [ ] F06: 렌더 횟수·API 요청 수·초기 표시 p95 비교, 20계정 fixture, 개인/업무 중복 및 모바일 접근성, Qwen 탭·기존 제어 회귀.
F01은 실행 검증 전. 나머지 단계에서 자동 사용량 수집을 확인하기 전 live account query 자체는 제거하지 않는다. 기존 상태 및 설정을 삭제하지 않는다.

2026-12-13 F02: modern snapshot GET does not initiate external reads; accepted request is marked pending, not a measurement. Selected manual refresh and bulk refresh both enqueue; legacy Codex refresh behavior remains only for old servers. V2 account availability summary excludes stale, error and missing observations. Test execution pending. Snapshot API is on the companion backend branch; no main merge or deployment yet.
