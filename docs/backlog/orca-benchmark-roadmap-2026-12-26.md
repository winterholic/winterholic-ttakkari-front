# 따까리 Orca 벤치마킹 — Frontend 실행 진입점 (2026-12-26)

**정본:** [백엔드의 36개 전체 개선 실행 계획](https://github.com/winterholic/winterholic-ttakkari-back/blob/main/docs/design/orca-benchmark-roadmap-2026-12-26.md). 2차 검토 반영본: [고정 커밋](https://github.com/winterholic/winterholic-ttakkari-back/blob/337fd6133d1dd2c0b241c215ed2fd77647da4e7c/docs/design/orca-benchmark-roadmap-2026-12-26.md). 실제 구현 전 최신 main의 정본을 읽는다. 이 파일은 별도 계획 정본이나 별도 백로그가 아니다.

## 사용자 목적 및 기본 원칙

Orca로 이전하거나 IDE/Bots/PMS를 복제하는 것이 아니라, 기존 따까리의 인증 안정성, 자율 실행 지속성, 계정/채팅 UI 성능 및 작업 관제, AI 네이티브 개발 경험을 개선한다. 사용자는 36개 모두를 추진하려고 하며 이미 존재하는 기능은 재사용하고 부족한 부분을 검증·보완한다. 사람이 세세하게 조작하지 않아도 에이전트가 자율적으로 진행하고 정말 필요한 판단만 요청한다. 광범위한 디자인 변경이나 임의 기능 삭제, 기존 접근성 회귀는 금지.

## Front 담당 및 cross-repo 협업

| 카드 | 프론트 작업 |
|---|---|
| 01–08 | 계정 auth/usage/eligibility/freshness 상태 구분, 오류·재시도 이유, 계정 진단 timeline, 중복 쿼리 감소; AccountsSection/UsageDialog 기존 구조 우선 |
| 09–16 | Goal/Run/Attempt/worker/외부 대기 상태 표현, durable journal cursor/reconnect, backpressure에 따른 gap/replay, 자동 재개·취소 상태 |
| 17–18 | ChatPage/RunBlock/Messages/useThreadFollow/MeasuredProse 조사, virtualization A/B, stable row anchor, 실제 사용자 follow intent, 실기기 회귀 |
| 19–24 | Activity Center, 엔진 내부 subtask 구분, 통합 탐색, 증분 캐시 무효화, 도구·로그 그룹화, 모바일 관제 |
| 25–28 | 인계 snapshot/외부 세션 출처·scope/압축 상태/대화 fork와 안전한 checkpoint의 필요한 UI |
| 29–32 | 시각 피드백(브라우저 선택 요소→작업 요청), diff 인라인 리뷰, multi-repo evidence, workspace setup/cleanup 상태 |
| 33–36 | automation receipt/retry/host capability/외부 event 상태와 지원하지 않는 엔진 기능의 명시; 기존 API 재사용 |

API 정본은 backend docs/api-contract.md, 데이터 타입은 실제 src/api/types.ts 및 관련 API 모듈. 04/07/12/19/22/33의 의미상 필드는 정본 §8.2 참조. 새 UI는 backend contract와 동기화된 fixture로 먼저 검증하고 운영 rollout은 backend→front. 실제 이름과 경로는 최신 코드에서 확인한다. 기존 account personal/work scope, session roles, 디자인시스템 및 12/24 UI 개선을 보존한다. MeasuredProse는 조사 시점 기준 기본 제품에서 제외된 실험이며 활성화되어 있다고 가정하지 않는다.

## 실행 및 검증

- 기존 [UI audit](../ui-audit/2026-12-24-usage-and-accessibility.md), [스크롤 E2E](../../scripts/e2e/chat-scroll/README.md), [README](../../README.md)를 먼저 읽는다.
- 기존 12개 scroll 시나리오 및 trusted input/원인 assert/±2px anchor 검증 유지. 50/250/500 Run의 summary/full을 각각 측정, 1/10/30/100계정 스트레스, 390/1440 viewport light/dark, Chromium/WebKit, 실제 iPhone Safari/PWA 터치·키보드·복귀 확인. 실기기 미검증은 별도 blocker이며 완료로 계산하지 않는다.
- 동일 fixture/환경의 기존 baseline과 개선 구현 비교, DOM/render/long task/heap/network 측정. 가상화와 follow 의도 분리, scroll anchor 보존, 접근성/검색/텍스트 선택/오류·승인 접근 유지. 성능 이득 없거나 회귀 시 원인을 해결하거나 대체안을 검증.
- pnpm install --frozen-lockfile, pnpm lint, TTAKKARI_NO_ENV_FILE=1 pnpm build, TTAKKARI_NO_ENV_FILE=1 pnpm test --run --maxWorkers=2, 해당 browser quality 및 E2E를 실행한다. 실제 명령은 현행 repo를 우선한다. 테스트 통과 수/exit code/commit SHA, 비교 수치, 실기기 증거(민감정보 제거), blocker를 정본의 G1–G6 및 X01–X10과 연결한다.
- P0~P3 전 항목은 포함하며 기존 충족이면 검증 증거로 닫는다. 공통 원인을 작업 묶음으로 수정하고 사용자에게 매 단계 승인 요청하지 않는다. 동일 파일 충돌과 기존 사용자 변경을 보호하고 CI/운영 검증은 기존 규칙을 따른다. 문서 작성만으로 구현 또는 배포 완료라고 표시하지 않는다.
