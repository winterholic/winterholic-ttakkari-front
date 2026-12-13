# Usage & Account Management V2 — Front
2026-12-13 · 진행 중
백엔드 전체 계획: https://github.com/winterholic/winterholic-ttakkari-back/blob/usage-account-v2/docs/backlog/usage-account-management-v2.md

- [x] F01 코드/테스트 작성: Codex·Antigravity 자동 관리 상세 기본 접힘, 개인/업무 occurrence별 단일 펼침, 선택한 계정만 subscriptionState 조회 및 마운트, 숨은 탭의 주기 조회 중지, 카드 간격 축소. 기존 수동 갱신/활성화/크레딧 및 모델별 한도 유지.
- [x] F02 코드/테스트 작성: V2 cached snapshot API + async refresh 예약. V2에서는 자동 live GET fanout 제거, 단일 30초/갱신 중 5초 조회, 전체 수동 갱신 1개 POST, 구버전 404 폴백 유지. 숨은 탭 자동 조회 중지.
- [x] F03 코드/테스트 작성: V2 공급자 그룹·검색·개인/회사 모드·상태 요약 필터, 비활성 기본 숨김, 우선순위/잔여량/초기화 정렬은 보기 전용.
- [x] F04 코드/테스트 작성: V2 compact rows, 한 계정 선택 상세 패널 (넓은 화면 우측, 좁은 화면 목록 위), 상세 모델 한도/크레딧/설정 지연 마운트. 기존 Dialog 정책상 nested drawer/sheet 미도입. 미관측·stale·인증 실패 구분.
- [x] F05 코드/테스트 작성: 수집 상태 진단, 마지막 시도/성공/다음 예정/연속 실패/소요 시간/재시도 제한, 2h/24h 갱신 지연 요약 및 문제 계정 필터. 진단 값은 실제 관측과 분리. 구버전 필드 누락 호환.
- [~] F06: 렌더 횟수·API 요청 수·초기 표시 p95 비교, 20계정 fixture, 개인/업무 중복 및 모바일 접근성, Qwen 탭·기존 제어 회귀. 2026-12-13 Mac 격리 환경 실측 완료(아래 F06 실측). 모바일·WebKit 실측, Qwen 탭 회귀, 실계정 확인은 남음.
F01은 실행 검증 전. 나머지 단계에서 자동 사용량 수집을 확인하기 전 live account query 자체는 제거하지 않는다. 기존 상태 및 설정을 삭제하지 않는다.

2026-12-13 F02: modern snapshot GET does not initiate external reads; accepted request is marked pending, not a measurement. Selected manual refresh and bulk refresh both enqueue; legacy Codex refresh behavior remains only for old servers. V2 account availability summary excludes stale, error and missing observations. Test execution pending. Snapshot API is on the companion backend branch; no main merge or deployment yet.

2026-12-13 F03/F04: V2 snapshot servers use the compact view; legacy server UI remains unchanged during migration. All account controls retained in detail; explicit reset-credit/activation unchanged. Status counts are per selected pool; work accounts not duplicated. Sort only within provider groups. Browser/mobile validation and full CI pending.

CI follow-up: d43df8e typecheck/build and 201 test files passed (2 skipped), lint failed on synchronous setState in close effect. Removed that state effect and reset via explicit dialog close; new compact UI verification pending. Detail navigation closes dialog and narrow containers place detail above list.

2026-12-13 F05: diagnostic section is collapsed by default; no new provider calls or per-account queries. Latest backend health payload is optional. CI and device/soak verification pending.

CI follow-up: e0a22db build/typecheck and 201 test files passed (2 skipped); React refs lint flagged refreshAccount passed through the compact view. Removed parent mutable refresh refs; use explicit per-account query fetch on legacy servers and state/server coalescing on V2. Verification of this correction pending.

2026-12-13 verification: 00fd76d frontend quality passed and Chromium passed; prior WebKit chat S3 failed outside usage modal (retry pending). Added dedicated synthetic 20-account browser smoke at 320/390/1440 widths, initial display time/request counters, filters, detail lazy request, overflow and console error checks, in both browser jobs. Changed desktop split breakpoint to 38rem because lg dialog content cannot reach 45rem. Unit fixture now uses 20 accounts. Browser timings are development fixture timings, not production API p95. Results pending.

## F06 실측: 20계정 사용량 화면 (2026-12-13, 개발 환경)
원본: `docs/perf/usage-v2-browser-mac-20261213.json`. 백엔드와 CPU·메모리 수치는 back 백로그 'Mac 실환경 검증: 20계정 성능'.

**조건.** 운영 빌드(`vite build`, VITE_API_BASE 는 격리 API) + `vite preview`, headless Chrome 158(Playwright 1.56.1, 1440x900, 서비스워커 차단), 격리 백엔드의 합성 20계정(활성 18, 업무 4). 공급자는 가짜라 실계정과 실제 호출이 없다. 반복마다 새 브라우저 컨텍스트라 캐시는 차갑다. 로컬 루프백이라 WAN, Vercel, 터널 지연은 빠져 있다. 재현: back 저장소의 `scripts/perf/run_usage_v2_perf.py --external-cmd "node scripts/perf/usage-v2-perf.mjs --runs=20 --observe-seconds=130"`(`PLAYWRIGHT_CORE`로 playwright-core 경로 지정).

세 경로를 같은 백엔드와 같은 데이터에 붙였다.
- `v2`: 이 브랜치 빌드, GET /api/accounts/usage/snapshot.
- `legacy-404`: 같은 빌드에서 snapshot 만 404 로 응답시켜 구버전 서버 경로(cached 1회 + 계정별 live GET)를 타게 한 것.
- `pre-v2`: V2 사용량 작업 직전 커밋(f6f4cbc^ = c854148)을 임시 worktree 에서 운영 빌드한 실제 이전 UI.

| 지표 | v2 | legacy-404 | pre-v2 |
| --- | --- | --- | --- |
| 초기 표시(메뉴 클릭 → 첫 계정 행), 20회 p50 / p95 / 최대 | 105.4 / 151.0 / 152.6 ms | 116.6 / 164.7 / 173.0 ms | 112.6 / 156.5 / 159.6 ms |
| 화면에 보인 계정 행 | 18(비활성 접힘) | 24(카드, 개인·업무 중복 포함) | 24 |
| 열고 3초 동안 React commit(20회 평균 / p50) | 2.0 / 2 | 15.1 / 18 | 17.8 / 18 |
| 열고 3초 동안 /api/accounts/* 요청 | 1 | 22 (snapshot 404 1, cached 1, 계정별 live 20) | 35 (cached 1, qwen 1, subscription 13, 계정별 live 20) |
| 3초 Long Task(20회 합) | 0 | 0 | 0 |
| 130초 열어 둔 동안 /api/accounts/* 요청 | 4 (snapshot 30초 주기) | 22 | 35 |
| 처음 60초 동안 전체 /api 요청 / 계정 요청 | 11 / 1 | 10 / 0 | 10 / 0 |
| 130초 React commit / DOM mutation | 16 / 14 | 34 / 28 | 42 / 39 |
| 130초 Long Task | 0 | 0 | 0 |
| 130초 브라우저 프로세스 트리 CPU 평균 / p95 / 최대 | 0.3 / 2.5 / 4.9 % | 0.4 / 1.5 / 9.9 % | 0.5 / 1.5 / 15.3 % |
| 130초 브라우저 RSS 평균 (최대) | 806 (815) MB | 830 (840) MB | 840 (873) MB |

대시보드를 닫은 채 셸만 연 20초 기준선은 API 2회, 브라우저 CPU 평균 1.8%, RSS 약 746MB였다(프로세스별 RSS 합이라 공유 메모리가 중복 집계되어 실제보다 크다).

**읽는 법.**
- 목표 초기 표시 500ms 이하는 이 조건에서 충족했다(v2 p95 151ms). 다만 초기 표시 시간 자체는 세 경로가 비슷해 시간 개선은 확인되지 않았다. 차이가 난 것은 요청 수와 렌더 횟수다.
- 열 때 계정 요청이 35 → 1, 3초 렌더가 약 18 → 2회. 130초 동안 열어 둔 요청은 35 → 4. 그만큼의 백엔드 호출(계정별 live GET 20개, 숨은 subscription 조회 13개)이 화면 조회에서 사라졌다.
- 처음 60초만 보면 pre-v2/legacy 는 폴링 주기(120초)가 아직 오지 않아 계정 요청이 0으로 찍힌다. 요청 비용은 열 때 몰려 있고 이후 120초마다 다시 온다. 그래서 130초 창을 함께 적었다.
- 렌더 횟수는 프로덕션 번들에서 React DevTools 훅의 `onCommitFiberRoot` 를 세어 얻었다. 컴포넌트 단위 렌더 시간은 아니다.
- Long Task(50ms 초과)는 세 경로 모두 0이었다. 20계정 규모에서는 메인 스레드 병목이 확인되지 않았다.

**측정 중 발견한 문제.**
- `scripts/ui-sweep/usage-v2-smoke.mjs`(afe7c9b)가 `window` 전역 선언이 없어 `pnpm lint`(`eslint .`)를 실패시켰다. `/* global window */` 를 추가해 `pnpm lint` 가 exit 0 이 되는 것을 확인했다(수정 전 exit 1, 오류 2건).
- Playwright 가 서비스워커를 막으면 `pwaUpdate.ts` 가 `reg.waiting` 읽기에서 TypeError 를 낸다. 하네스 조건에서만 생기는 현상이라 앱 결함으로 보지 않았고 측정에서 제외했다.

**하지 않은 것.** 320/390px 모바일 폭과 WebKit 측정, Qwen 탭·기존 제어 회귀 확인(afe7c9b 의 합성 스모크는 CI 영역이며 이 세션에서 실행하지 않았다), 실계정 화면, 프로덕션 도메인(Vercel/터널) 위 측정, 접근성 도구 검사. 개발 fixture 타이밍인 afe7c9b 스모크의 `initialDisplayMs` 는 위 실측과 구분해 쓴다.
