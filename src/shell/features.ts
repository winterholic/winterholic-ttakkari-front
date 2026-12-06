import type { IconName } from "../ui/Icon";

export interface Feature {
  /** 경로 첫 마디. 지금 어느 기능에 있는지 판단하는 기준이다. */
  root: string;
  to: string;
  icon: IconName;
  label: string;
  /** 부가 기능 모달에서 이름 아래 한 줄. 무엇을 하는 곳인지 이름만으로는 모를 때를 위해 둔다. */
  description: string;
  /** 모바일 하단 탭에 바로 둔다. 칸이 다섯뿐이라(채팅·셋·더보기) 새 기능은 기본으로 더보기에 들어간다. */
  mobileTab?: boolean;
  /** 모바일 더보기에 표시한다. 기본값은 true이며 데스크톱 부가 기능 목록에는 영향을 주지 않는다. */
  mobileMore?: boolean;
  /** 하단 탭 칸이 좁을 때 쓰는 짧은 이름. */
  tabLabel?: string;
}

/**
 * 사용자 메뉴의 관리 화면을 제외한 부가 기능. 데스크톱은 사이드바 "부가 기능" 모달에 보이고, 모바일은 하단 탭(mobileTab)과 더보기(mobileMore)에 나눠 보인다.
 * 새 기능은 라우트를 만들고 여기에 항목 하나만 넣으면 양쪽에 같이 나타난다. 순서도 이 순서다.
 */
export const FEATURES: readonly Feature[] = [
  { root: "research", to: "/research", icon: "search", label: "AI Research Lab", description: "논문·가설·실험의 근거를 연결하고 다음 연구로 이어가기" },
  { root: "remote-desktop", to: "/remote-desktop", icon: "server", label: "원격 데스크톱", description: "Mac 화면을 열고 터치·트랙패드·키보드로 조작" },
  { root: "notifications", to: "/notifications", icon: "important", label: "알림", description: "따까리·작업·일정의 알림을 유형별로" },
  { root: "weather", to: "/weather", icon: "sun", label: "날씨 브리핑", description: "수원 오늘 날씨와 서울 출퇴근·주간 예보" },
  // 작업 공간은 마지막 세션이 아니라 개요로 보낸다. 맥락 없이 특정 세션이 뜨면 무슨 화면인지 알 수 없었다.
  { root: "workspace", to: "/workspace", icon: "workspace", label: "작업 공간", description: "세션별 결과물을 보며 이어서 지시" },
  { root: "library", to: "/library", icon: "library", label: "보관함", description: "모든 결과물을 날짜별로" },
  { root: "context-library", to: "/context-library", icon: "context-library", label: "맥락 도서관", description: "RAG 색인과 온톨로지가 어떻게 쌓였는지 한눈에" },
  { root: "context-sharing", to: "/context-sharing", icon: "share", label: "맥락 공유", description: "외부 공유 사이트 상태와 프로젝트 접근 키 관리" },
  { root: "knowledge-library", to: "/knowledge-library", icon: "kb-library", label: "지식 도서관", description: "공식 문서·표준을 원문 근거와 함께 보관하고 문단 단위로 검색" },
  { root: "collect", to: "/collect", icon: "hard-drive", label: "수집 관리", description: "공식 문서·피드 수집 출처, 실행, 검토, 전달 결과와 하루 한도" },
  { root: "files", to: "/files", icon: "folder-search", label: "파일", description: "Mac Studio 파일 찾기·폰에서 보내기" },
  { root: "memos", to: "/memos", icon: "memo", label: "메모", description: "카테고리·태그로 정리하는 메모", mobileTab: true },
  { root: "calendar", to: "/calendar", icon: "calendar", label: "캘린더", description: "일정과 한국 공휴일", mobileTab: true },
  { root: "checklists", to: "/checklists", icon: "circle-check", label: "체크리스트", description: "매일 할 일과 고정 항목 체크·알림" },
  { root: "meetings", to: "/meetings", icon: "mic", label: "회의록", description: "녹음·전사에서 결정과 할 일을 정리" },
  { root: "pms", to: "/pms", icon: "kanban", label: "PMS", description: "프로젝트 현황·칸반·이슈를 한눈에" },
  { root: "wbs", to: "/wbs", icon: "wbs", label: "WBS", description: "작업 분해 트리와 간트 일정" },
  { root: "games", to: "/games", icon: "gamepad", label: "게임 스튜디오", description: "게임 화면을 보며 AI에게 고쳐 달라고 맡기기" },
  { root: "creative", to: "/creative", icon: "palette", label: "콘텐츠 스튜디오", description: "음악과 장면을 조합해 자막이 있는 영상 만들기" },
  { root: "logs", to: "/logs", icon: "terminal", label: "로그·이슈", description: "운영 오류를 이슈로 묶어 보고 배포 실패 원인 확인" },
  { root: "design-systems", to: "/design-systems", icon: "library", label: "디자인시스템", description: "프로젝트별 토큰·컴포넌트·사용 지침과 원본 조회" },
  { root: "harness", to: "/harness", icon: "shield", label: "하네스", description: "Claude·Codex·Antigravity 설정과 따까리가 세션에 주입하는 지침을 한 곳에서 읽기" },
  { root: "artcraft", to: "/artcraft", icon: "palette", label: "ArtCraft", description: "사진·PDF·문서·영상 같은 창작 작업을 에이전트에게 시키기" },
  { root: "github", to: "/github", icon: "git-branch", label: "GitHub", description: "내 프로필·조직·저장소와 코드·PR·이슈·Actions를 폰에서 읽기" },
  { root: "repo-appraisal", to: "/repo-appraisal", icon: "gauge", label: "저장소 평가", description: "GitHub 저장소의 품질·구조·유지보수를 점수와 등급으로" },
  { root: "reverse", to: "/reverse", icon: "search", label: "리버스 엔지니어링", description: "대상을 자연어로 설명하고 관찰·검증을 거쳐 작업공간에 소스코드로 재현" },
  { root: "notebooklm", to: "/notebooklm", icon: "notebook", label: "NotebookLM", description: "자료를 노트북에 모아 소스를 근거로 질문하고 인용으로 확인" },
  { root: "tts", to: "/tts", icon: "volume", label: "음성 생성", description: "글을 Mac Studio의 로컬 음성으로 만들어 듣고 내려받기" },
  { root: "stocks", to: "/stocks", icon: "chart", label: "주식 투자", description: "토스증권 연결 상태를 확인하는 읽기 전용 기초 틀" },
];

/** 지금 경로가 어느 부가 기능 안인가. 채팅·설정처럼 목록에 없는 화면이면 undefined. */
export function featureAt(pathname: string): Feature | undefined {
  const root = pathname.split("/")[1];
  return FEATURES.find((f) => f.root === root);
}

/** 모바일 더보기 화면에 모을 기능: 하단 탭에 자리가 없는 것 전부. */
export const moreFeatures = (): Feature[] => FEATURES.filter((f) => !f.mobileTab && f.mobileMore !== false);

/** 탐색 디렉터리의 분류와 검색. 신규 기능은 명시적으로 분류하기 전에도 기타에 노출된다. */
export const FEATURE_GROUPS = {
  "업무·생산성": [
    "notifications",
    "workspace",
    "library",
    "files",
    "memos",
    "calendar",
    "checklists",
    "meetings",
    "pms",
    "wbs"
  ],
  "AI·지식·연구": [
    "research",
    "context-library",
    "context-sharing",
    "knowledge-library",
    "collect",
    "notebooklm"
  ],
  "개발·운영": [
    "remote-desktop",
    "logs",
    "design-systems",
    "harness",
    "github",
    "repo-appraisal",
    "reverse"
  ],
  "창작·미디어": [
    "games",
    "creative",
    "artcraft",
    "tts"
  ],
  "생활·금융": [
    "weather",
    "stocks"
  ]
} as const;

export function groupFeatures(features: readonly Feature[], query = "") {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const visible = features.filter((f) => terms.every((term) => `${f.label} ${f.description} ${f.root}`.toLocaleLowerCase().includes(term)));
  const groups = Object.entries(FEATURE_GROUPS).map(([label, roots]) => ({
    label, items: visible.filter((f) => (roots as readonly string[]).includes(f.root)),
  }));
  const other = visible.filter((f) => !groups.some((group) => group.items.includes(f)));
  return [...groups, { label: "기타", items: other }].filter((group) => group.items.length > 0);
}
