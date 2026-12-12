# Frontend quality overhaul / UI·UX 통합 개선
기준: 2026-12-06 main 6dec8e4812fce75e165f18da054116a234f131f9. 기존 ttakkari 디자인 시스템과 기능/API 계약을 보존한다. 모든 수정은 작은 검증 가능한 단위로 main에 fast-forward 반영한다. 시각/실기기 검증 없는 항목은 완료로 표시하지 않는다.

> 디자인 개편은 [따까리 디자인 개편 계획](design-overhaul.md)을 함께 따른다. 기능·성능 개선은 이 장부에서 유지하고, UI-05/06/07/08의 화면 설계·시각 품질 판단은 신규 계획의 사용자 요구, 양면 디자인 리뷰 및 DESIGN-xx 증거를 교차 기록한다. 기존 통과 결과나 체크 상태는 변경하지 않는다.

## 작업 장부
- [ ] UI-01 일반 대화·캔버스 스크롤 관리 통합; 사용자 터치/관성 우선, 새 메시지 이동, 이전 기록 위치 보존; 단위·E2E·iPhone 실기기.
- [ ] UI-02 긴 대화 성능: 100/500/1000 메시지 DOM·렌더링·프레임·메모리 계측, 앵커 탐색/폴링/마크다운 최적화. 가상화는 가변 높이 및 iOS 검증 후 선택; content-visibility 무조건 재도입 금지.
- [ ] UI-03 공통 화면 셸, 헤더, 키보드, safe-area, 중첩 스크롤, 모달/메뉴. 실제 포커스·회전·브라우저 뒤로가기 검증.
- [ ] UI-04 더보기·데스크톱 기능 탐색: 카테고리/검색/즐겨찾기/최근 사용, 모든 기존 링크 유지.
- [ ] UI-05 DS 공통 버튼, 카드, 리스트, 배지, 폼, 필터, 탭, 표, 오류/빈/로딩 상태. 기존 baseline 157건 항목별 정당화 또는 제거; baseline 늘려 우회 금지.
- [ ] UI-06 페이지 전수 검수 (아래 목록), 실제 데이터가 있는 fixture 및 조건부 상태를 모두 캡처.
- [ ] UI-07 모바일 레이아웃/접근성 및 성능: 320/390/430/768/1024/1440, 라이트/다크, 긴 한글/영문/URL, 터치 영역, 키보드 및 스크롤.
- [ ] UI-08 검증 자동화: App 라우트/기능 registry와 sweep inventory 대조, 누락/redirect/오류 화면 검사 실패 처리, Chromium/WebKit/조건부 모달, 시각 회귀와 CI.
- [ ] UI-09 최종 통합: 모든 기능 경로 및 회귀 검증, 실제 iOS Safari/PWA 확인, 변경 전후 증거 기록.

## 페이지별 체크리스트
각 항목: 기본·상세·편집·오류·빈·로딩·권한·실행 중 상태(해당 시), 데스크톱/모바일, 라이트/다크. 디자인 통일만 아니라 핵심 작업 완료 가능 여부까지 확인.
- [ ] 개인/회사 홈·캔버스·대화·작업 트리·실패 작업
- [ ] 더보기·공통 메뉴·알림·로그인
- [ ] 작업 공간·파일·보관함·결과물 뷰어(문서/코드/PDF/시트/미디어)
- [ ] 맥락 도서관·항목 상세·맥락 공유
- [ ] 지식 도서관·수집 관리·검토
- [ ] Research Lab(대시보드/라이브러리/디자이너/모니터/분석/기록)
- [ ] PMS·WBS(목록/상세/칸반/간트/노트/이슈)
- [ ] 콘텐츠 스튜디오(기획/장면/편집/기록/레거시)
- [ ] ArtCraft·게임 스튜디오
- [ ] GitHub(코드/PR/이슈/Actions/상세)·저장소 평가·리버스 엔지니어링
- [ ] 하네스·디자인시스템·계정·비서 관리·서버 리소스·운영 로그
- [ ] 회의록·공개 회의록·메모·캘린더·체크리스트
- [ ] 원격 데스크톱·NotebookLM·TTS·날씨·주식/토스증권

## 검증 계약
- 사용자 조작 중 자동 스크롤이 끼어들지 않음. 정지 후 읽던 기준 메시지 유지, 명시적 하단 이동 복귀, 세션 변경/키보드/뒤로가기 확인.
- 기존 기능/권한/라우팅/API 유지. 스크롤 가능한 곳은 의도한 영역만; 무의미한 가로 넘침/클리핑 없음.
- 테스트: tsc/build, vitest, eslint/ui-lint, 기존 chat-scroll 및 layout sweep. 실제 iOS 관성/키보드와 시각 QA는 별도 증거 필요.
- 변경 전후 수치·스크린샷·실행 명령·결과·미실행 사유 기록. 테스트 작성과 실행 성공을 구분한다.

## 진행 기록
- 2026-12-06: 정적 감사 기반 계획 등록. 기존 157 lint baseline, 수동 sweep 경로 누락, DeskThread 강제 하단 이동, 일반 채팅 touch/ResizeObserver 충돌 후보 확인. 실기기 원인은 미확정.

- UI-01 1차 구현: DeskThread 강제 scrollTop 제거 및 공통 훅 적용, 터치 드래그/관성 구간에서 ResizeObserver 직접 보정 억제, 관련 회귀 테스트 추가. 정적 확인만 수행; tsc/vitest 및 실제 iOS 실행은 아직 필요. UI-01은 열린 상태로 유지.

- UI-04 1차 구현: 모바일 더보기와 데스크톱 부가 기능 모달을 공통 FeatureDirectory로 통합, 5개 카테고리·설명 검색·기기 로컬 즐겨찾기·미분류 fallback, 기존 링크 보존 테스트와 검색/즐겨찾기 테스트 추가. 최근 사용 및 실제 화면/테스트 실행 검증은 미완료.

- UI-08 1차 구현: App.tsx의 명시 라우트 67개 중 기본 sweep 대상 29개, 누락 38개를 정적 대조. coverage.mjs 및 baseline으로 신규 누락/유효하지 않은 메뉴 경로를 lint에서 검출하도록 연결. --strict는 기존 누락도 실패 처리. 라우트 예약 여부만 확인하며 브라우저 렌더링·상태별 fixture·하위 wildcard는 별도 검증 필요. 커넥터에서 동일 매칭 계산 수행, 실제 Node/브라우저 실행은 미수행.

- UI-02 1차: 일반/캔버스 스레드의 normal-flow 직계 메시지 앵커 위치 탐색을 순차 rect 측정에서 이진 탐색으로 변경. 100/500/1000개 합성 DOM rect 호출 상한 테스트 및 긴 메시지/중첩/빈 영역 테스트 추가. DOM selector 자체는 여전히 전체 후보를 조회하고 DOM 개수는 동일; 실제 FPS/메모리/브라우저 테스트 미실행. 가상화는 보류.

- UI-02 2차: useNearViewport의 동일 margin IntersectionObserver를 공유하고 관찰 완료/언마운트 시 개별 대상 해제. 500개 대상 공유 및 해제 계약 테스트 추가. 실제 브라우저 성능 및 Vitest 미실행.

- UI-03 1차: iOS 키보드로 visual viewport만 축소되는 경우 실제 보이는 높이를 모바일 앱 셸/모달에 전달하고 숨겨진 탭바 위 토스트 여백 조정. 포커스 해제·viewport 복구·확대·언마운트 회귀 테스트 추가. 기존 dvh 및 focus fallback 유지; 실기기·Vitest 미실행. safe-area 및 중첩 스크롤 전수 검증 미완료.

- UI-05/06 1차: 맥락 도서관 통계/막대/검색/품질 및 비서 관리 편집/흐름도, PMS 칸반·통계·탭의 좁은 폭 대응과 토큰 정비. 세 파일의 실제 규칙 수를 ui-lint 동일 정규식으로 재계산해 기준선 157→99건(감소 58); 전체 lint/브라우저/실기기는 아직 미실행. PMS 간트의 의도적 nowrap은 남김. 시각 검수 전에는 페이지 완료 체크 금지.

- UI-05/06 2차: 날씨의 공통 테두리/타이포/접근성 클래스와 360 이하 레이아웃, 리버스 엔지니어링의 반응형 필터/메트릭/설정/긴 경로, 공통 엔진·계정 배지의 넘침과 줄바꿈 정비. 동일 규칙 재계산 기준선 99→69건. 엔진별 식별 색상 15개는 임의로 상태색으로 변경하지 않고 유지; 실제 대비/DS 브랜드 토큰 정책 검토 필요. reverse 상단 여백 등 브라우저 검수 전 완료 체크 금지.

- UI-05/06 3차: 맥락 도서관 근거·검토(kn), 지식 도서관(kb/kb3), 수집 관리 및 검토 작업공간의 카드/폼/탭/지표/단계/필터를 좁은 콘텐츠 폭에 대응하도록 보완. 모바일 검토 상단 고정 페이지 이동을 해제하여 본문 공간 확보. 기존 규칙 동일 재계산 기준선 69→65건. 실제 브라우저/실기기/전체 lint 미실행.

- UI-05/06 4차: 콘텐츠 스튜디오의 의도/조건 편집, 장면 검토, 비교 및 레거시 화면과 Research Lab의 라이브러리/디자이너/분석 배치 보완. 창 폭이 아닌 creative-content/research-content 컨테이너 폭으로 복수 열 전환, 좁은 폭에서 sticky 중첩 스크롤 축소 및 긴 문구/터치 타깃 개선. 기존 규칙 동일 재계산 기준선 65→63건. 실제 브라우저/실기기/전체 lint 미실행. 기존 콘텐츠 데이터와 승인/제작 계약은 변경하지 않음.

- UI-05/06 5차: 회의록 진행 단계/화자·검토/공유 문서 safe-area, 파일 전송·검색·보관함의 여백과 좁은 폭, 코드·미디어 뷰어를 보완. 수정 CSS의 기존 검사 정규식 재계산 기준선 63→50건. 회의록 content-visibility 및 대화 가상화는 실측 전 유지. 전체 lint/Vitest/브라우저 미실행.

- UI-05/06/07 6차: 계정 관리/사용량/서버 리소스 좁은 콘텐츠 폭에서 계정명·수치·관리 버튼·기간 선택 배치 및 터치 크기 개선. 비활성 탭 DOM은 유지하되 inert/aria-hidden으로 키보드·접근성 트리 제외, 기존 탭 전환 테스트에 계약 검사 추가. 수정 CSS 규칙 재계산 기준선 50→44건. 전체 lint/Vitest/실기기 미실행.

- UI-05/06/07 7차: 메모 편집/태그 터치 영역, 캘린더 좁은 폭 도구줄·일정 폼 safe-area, 알림 목록 및 푸시 설정 정비. 메모 캐럿 sticky 도구막대/visual viewport 경계 보완 및 blur/unmount 시 여백 회수, 순수 좌표 회귀 테스트 추가. 수정 CSS 규칙 재계산 기준선 44→39건. 전체 lint/Vitest/실기기 미실행.

- UI-08 2차: GitHub Actions Frontend quality 추가. main push/PR/수동 실행, frozen lockfile·Node 24/pnpm 10·환경 파일 미사용, lint+UI/coverage·타입/build·Vitest 각각 실행, 동일 ref 이전 실행 취소 및 20분 상한. 레포의 최초 CI 실행 결과 확인 필요; 브라우저 sweep 및 실기기 검증은 별개.

- UI-08 최초 CI(47650130414): 설치·타입/build 통과, ESLint 오류 1/경고 2, Vitest 13 실패(4파일, 188파일 통과/2 skip). ResizeObserver 미지원 안전 처리 및 회귀 검사, 메모 visualViewport fixture scale/확대 검사, 실제 탭을 전환해 접근성 계약을 검사하도록 Resources/Usage 테스트 수정(비활성 inert 유지), Storyboard 해시 변경 시 렌더 중 검토 무효화 및 reverse 경고 2건 수정. 새 CI 재검증 필요.

- UI-08 두 번째 CI(47724558866): 전체 lint/UI 토큰/라우트 검사 통과(39 baseline), Vitest 1,956 통과/10 skip, 192파일 통과/2 skip. tsc의 ResourcesPanel.test.tsx getByRole 옵션 exact(TS2769) 제거: name 문자열은 기본 정확 일치이며 검증 범위 유지. 새 CI에서 build 및 배포 재확인 필요.

- UI-08/02: 3차 CI(47725925366) lint/build/Vitest 1,956 통과(10 skip), Vercel 성공. 별도 Browser quality CI 추가: Chromium/WebKit 분리, 기존 스크롤 E2E, 실제 더 보기로 100/500/1000 메시지 로드 및 휠 이동 검증·현재 findAnchor 계측, 15개 대표 경로 × 320/390 × light/dark 모바일 스크린샷/가로 넘침/라우트/앱 오류 검사, JSON/PNG 증거 보관. 외부 DS 체크아웃 및 실제 계정 불필요. 최초 브라우저 CI 결과 미확정; 전체 라우트·실기기 검증 미완료.

- UI-08 최초 Browser quality CI(47726693460): ubuntu-latest=26.04에서 고정 Playwright 1.56.1의 OS 의존성 설치 실패, 실제 브라우저 테스트 0건. 호환 Ubuntu 24.04 runner 고정. Frontend quality(47726693570) lint/build 성공, 1,955 pass/1 timeout/10 skip: 문서 50개 선택 검사에서 접근성 DOM 탐색 50회를 한 번으로 줄이고 해제·재선택 검사 추가, 해당 테스트만 15초 상한. 전체 timeout/skip 정책 유지. 재실행 결과 확인 필요.

- UI-02/08 실제 Browser CI(47743103051): Chromium 100/500/1000 메시지 frame P50 16.7/16.7/16.7ms, WebKit 26/37/66ms(P95 88/88/94), DOM 2173/6672/12531, 앵커 rect 9/11/12회. 단일 headless 표본(실기기 미확인). Chromium 모바일 S1 입력 fallback 오류: CDP touchStart/Move/End로 8회 실제 상향 이동 및 앵커 유지 검증, 휠 정량 계약 유지. WebKit S2 키보드 한 번(기존 2회 182px, wheel 62px/흔들림 0), S4 요청 수집 및 실제 상단 응답 선택/timeout 개선(원인 증거 없으면 실패). /accounts 누락 google-accounts fixture 보강, /files WebKit 320px 329px overflow 후보 native input min-width/box sizing 개선, 실패 화면 실제 경로/오류/넘침 요소 로깅. WebKit layout containment 실험만 추가(제품 CSS에 미적용), longtask 미지원 null. Frontend quality(47743103015) 전체 통과. 재실행 필요.

- UI-01/02/08 Browser CI(47744882452): 118/120 화면 통과, /accounts 해결, /files 320px WebKit 329/320 남음. 1000 메시지 WebKit P50 65→41ms containment 실험, P95 96→94ms(단일 표본, 제품 미적용). Chromium mobile S1 상향 터치 앵커 266px 이동 및 위치 유지에도 문서 높이 증가로 절대 scrollTop 판정 오류: 동일 메시지 좌표로 검증. WebKit S2 실제 키보드 상향 후 재추적(366px 흔들림): 상향 의도 latch(명시적 하향 입력 전까지 자동 복귀 금지), programmatic scroll lastTop 동기화 및 회귀 테스트 추가. 키 이동량은 WebKit 기본 동작에 맞춰 상한 200px, 휠 60px 경계 검증 유지. 파일 native radio 폭 제한 후보 및 내부 scrollWidth 원인 로깅 보강. containment 전용 전체 WebKit 회귀 별도 실행 추가. Frontend quality(47744882471) 1956 pass. 새 CI 재검증 필요.

- UI-02/08: db915837 baseline Chromium + WebKit 기본 스크롤 전부 통과, Chromium 60/60 화면, frontend CI 47783585403 통과 및 Vercel 성공. WebKit containment 회귀도 통과, 모바일 레이아웃 최종 결과 진행 중. 과거 Run의 inactive useRunStream foreground 구독/재렌더 제거; 활성 구독자는 공용 visibility/pageshow/online 리스너 공유. TTS 설정 storage 리스너 공용화(교차 탭 동기화 유지), 완료 Run의 닫힌 파일 변경/계정 전환 목록을 열 때만 mount하고 닫으면 제거(200개 변경 fixture 테스트). Browser CI 실행 중 새 main으로 증거 취소하지 않도록 concurrency cancel=false. 전체 대화 DOM 가상화/실기기 성능은 미완료; 최종 WebKit 성능/화면 로그 확인 뒤 containment 적용 판단.

- UI-03/08 최종 db915837 Browser CI: 기본 스크롤 양 엔진 + containment WebKit 회귀 통과; 모바일 118/120. /files 320px 내부 진단에서 input.transfer__file 실제 rect 91px, scrollWidth 107~115px 확인(버튼과 정렬 정상). 슬롯 overflow:clip, native input overflow:hidden, focus ring 안쪽으로 이동해 페이지 전체 숨김 없이 native 내부 넘침만 차단. 동일 검사 재검증 필요. WebKit 1000 메시지 containment P50 83→84ms, P95 115→124ms로 직전 65→41ms 개선 재현 안 됨: 제품 적용 보류. 이후 다회 교차 측정 및 구조적 DOM 감소 우선.

- UI-02/08 measured-prose 실험 후보(DEV + 명시 flag 전용, production build 미활성): 완료 Markdown의 실제 rect 높이만 유지하며 1600px overscan 바깥 정적 본문을 unmount/복원. direct article anchor·사용자 메시지·카드·TTS·stream 유지, 링크/폼/이미지/선택 텍스트 pin, 실제 scroll root별 IO/RO 공유, width/font 변경 시 복원 후 재측정, 원문 변경 시 높이 폐기. 단위 회귀 및 WebKit 1000 메시지 current/measured 2표본씩 비교, parked/visible 확인 및 기존 전체 회귀 검사 추가. containment 반복 효과 미입증으로 정규 CI 실험을 measured-prose로 대체(기존 variant 수동 실행 유지). 브라우저 찾기/키보드 접근성/실기기/빠른 플링 중 복원 지연 위험이 남아 production 적용 금지. 8c482737 Vercel/lint/build 통과, Vitest 1959 pass/1 fail/10 skip: useForegroundResync 이전 hidden test 미정리로 shared listener spy 0건, afterEach cleanup 추가. 새 CI로 누적 변경 재검증; 대기 중 이전 browser run은 최신 누적 실행으로 대체될 수 있음.

- UI-01/02/08 999fbd35 CI(47786366600/47786366244): lint/build/1962 tests pass(10 skip), Vercel 성공, 모바일 Chromium/WebKit 120/120(파일 native overflow 해결), Chromium 회귀 전부 통과. WebKit 기본/실험 S2 동일 118px wheel departure(허용 110 초과)만 실패, jitter=0 및 refollow 성공. mock pause/resume과 마지막 생성 문장 수신 확인으로 active Run에서 입력 거리 측정 중 높이를 고정, 실제 gap 40~96px 검증 후 즉시 생성 재개·성장 후 jitter/refollow 검증. measured-prose 1000 summary 메시지 비교 DOM 12541→11559(-7.8%), P50 48→55ms, P95 69→78ms, history load 10071→10779ms: 제품 미적용 유지, 정규 CI에서 반복 실험 제거(수동 dispatch로 유지). 대신 full-results 장문 500 Run 합성 스트레스 시험 추가. 생산 최적화: offscreen Run useQuery subscribed=false(near 도달 시 정상 fetch/구독), 보수적 단일 일반 문단 Markdown fast path(기존 parser DOM 비교 및 문법 예외 테스트), 시간 formatter 재사용. 새 CI 실측 전 효과 주장 금지; 장문 full fixture와 summary fixture를 별도 비교.

- UI-01/02/06/08 67a9ee06 CI(47790904509/47790904468): lint/build/1989 tests pass(10 skip), Vercel success, 120/120 모바일 화면. 양 엔진 S2 유일 실패: pause 중 56px scrollHeight 증가, 실제 휠 이동 60px, jitter 0 및 refollow 성공. 원인 후보 확정 구조: 기존 sticky jump button 정상 flow 32px + turn gap 24px. 두 Chat/DeskThread에서 zero-height sticky slot + 내부 버튼으로 변경, pointer-events 및 앵커 제외, 기존 위치/height assertion 유지 및 버튼 뷰포트 내 위치 단언 추가. 재실행 전 해결 확정 금지. WebKit full 1000 메시지 DOM 16701, load 13641ms, P50 48/P95 102ms(단일 표본, summary P50 89/P95 119ms로 부하 변동 큼, 직접 개선 비교 불가). 정규 모바일 strict smoke 15→29 경로/뷰 사례(232 captures), 기존 fixture 보강 reverse/games 빈 상태, 공용 ci-routes inventory를 정적 coverage에 합산(실행 성공과 구분, baseline 삭제하지 않음). public/index.html 변경도 브라우저 CI 발동. 장문 렌더 추가 최적화 및 실기기 검증 미완료.

- UI-01/03/05/06/08 e84ff573 CI(47792808409/47792808018): Chromium/WebKit 전체 scroll+232 mobile smoke+long history perf, lint/build/unit, Vercel 모두 성공. jump overlay 수정 검증 완료(실제 iPhone은 별도). Notifications: 선택/키보드 포커스된 탭만 자체 scrollLeft 보정, 본문 스크롤·백그라운드 카운트 갱신 위치 유지, focus preventScroll, 2 regression tests, 중복 CSS 정리. Tasks: root gap/필터 부모 padding/스켈레톤 grid gap, PMS: 좁은 폼 minmax clamp, 카드 헤더·배지 wrap, 날짜 축 label overflow 및 상태 pill shrink 차단. Canvas 0px→0, Goal icon baseline 정렬. UI lint baseline 39→32(7건 감소), 기존 브랜드 색·의도적 값 유지. 새 CI/실기기 재검증 필요; 가상화 미적용.

- UI-05/06/08 21bd79b8 CI(47828702452): 1990 tests pass/10 skip, build·Vercel success, UI lint only orchestrator report-message__body residual margin(기준선 0). 실제 details open grid gap로 수정, 기준선 상향하지 않음. Reverse detail 비교 카드·근거·raw disclosure·설정 label에 부모 gap, 좁은 컨테이너에서 1열/2열 metrics border, 긴 경로와 로그 wrap 및 터치 영역 개선. Creative scene 근거·품질·수정·revision 비교에 부모 gap, summary touch, container query 및 긴 결과 텍스트 줄바꿈. UI baseline 32→20 예상(파일별 child-margin 규칙 정적 재확인, CI 미실행). strict smoke 29→32 cases(256 captures): populated synthetic reverse reconstruction, creative workspace/records empty fixture. 해당 화면의 실제 자료 및 고급 상호작용/실기기 검증 미완료. 직전 browser 양쪽 기본 scroll pass, layout 진행 중. measured-prose 여전히 off.
