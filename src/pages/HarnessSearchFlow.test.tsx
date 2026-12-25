import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router";

const h = vi.hoisted(() => ({
  summary: vi.fn(), search: vi.fn(), item: vi.fn(), layers: vi.fn(), group: vi.fn(), projects: vi.fn(), project: vi.fn(),
}));
vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  getHarnessSummary: (...a: unknown[]) => h.summary(...a),
  searchHarness: (...a: unknown[]) => h.search(...a),
  getHarnessItem: (...a: unknown[]) => h.item(...a),
  getHarnessLayers: (...a: unknown[]) => h.layers(...a),
  getHarnessGroup: (...a: unknown[]) => h.group(...a),
  getHarnessProjects: (...a: unknown[]) => h.projects(...a),
  getHarnessProject: (...a: unknown[]) => h.project(...a),
}));
import { HarnessPage } from "./HarnessPage";

const counts = (total: number, missing = 0, warnings = 0) => ({ total, present: total - missing, missing, inactive: 0, warnings });
const card = (id: string, label: string, short: string, kind: string, total: number, extra: Record<string, unknown> = {}) => ({
  id, label, short, kind, blurb: `${label} 설명`, ...counts(total, 1, id === "claude" ? 2 : 0), exists: total > 1,
  concerns: [{ id: "instruction", label: "지침", total: 2, present: 2 }, { id: "skill", label: "스킬", total: total - 2, present: total - 2 }], ...extra,
});
const summary = {
  generated_at: 1_792_000_000, total: 579, present: 570,
  categories: [{ id: "skill", label: "스킬", total: 322, present: 321, missing: 1, inactive: 4, warnings: 2 }],
  engines: [{ id: "claude", total: 340 }], scopes: [{ id: "global", total: 400 }],
  warning_total: 2, warning_kinds: { broken_ref: 1, duplicate: 1, too_long: 0, other: 0 },
  warnings: [
    { item_id: "aaaaaaaaaaaaaa", name: "harness-engineering", category: "skill", engine: "claude", kind: "broken_ref", message: "깨진 참조: ~/.claude/skills/x.md", count: 1 },
    { item_id: "bbbbbbbbbbbbbb", name: "skill-creator", category: "skill", engine: "claude", kind: "duplicate", message: "중복 이름 3곳", count: 3 },
  ],
  session_kinds: ["desk", "lead", "worker", "orchestrator"], layer_engines: ["claude", "codex", "antigravity", "muse", "qwen-local"],
  groups: [
    card("claude", "Claude 하네스", "Claude", "main", 330),
    card("codex", "Codex 하네스", "Codex", "main", 18),
    card("muse", "Muse 하네스", "Muse", "main", 34),
    card("qwen", "Qwen Code 하네스", "Qwen Code", "main", 14),
    card("antigravity", "Antigravity 하네스", "Antigravity", "main", 45),
    card("ttakkari", "따까리 하네스", "따까리", "ttakkari", 194),
    card("projects", "프로젝트별 하네스", "프로젝트", "projects", 46, { projects: 16, company_projects: 3 }),
  ],
  labels: { concerns: { instruction: "지침", skill: "스킬" }, layers: { user: "사용자 전역" }, groups: {} },
};
const row = {
  id: "aaaaaaaaaaaaaa", category: "skill", name: "handoff", group: "스킬", description: "현재 대화를 인계 문서로 작성한다.",
  scope: "global", engine: "claude", sessions: ["lead", "worker"], source: "file", path: "~/.claude/skills/handoff/SKILL.md",
  mtime: 1_791_000_000, present: true, active: true, active_note: "프롬프트의 스킬 목록에 노출", kind: "markdown",
  chars: 4200, lines: 90, masked: 0, warnings: [], alias_of: null,
  hgroup: "claude", concern: "skill", layer: "user", project: "", pool: "",
  crumb: [{ kind: "group", id: "claude", label: "Claude 하네스" }, { kind: "concern", id: "skill", label: "스킬" }],
};
const missing = {
  ...row, id: "cccccccccccccc", name: "GEMINI.md", category: "instruction", engine: "antigravity", present: false, active: false, active_note: "파일 없음",
  chars: 0, lines: 0, mtime: null, description: "Gemini 지침", sessions: [], hgroup: "antigravity", concern: "instruction",
  crumb: [{ kind: "group", id: "antigravity", label: "Antigravity 하네스" }, { kind: "concern", id: "instruction", label: "지침" }],
};
const detail = {
  ...row, body: "# 인계\n\n본문 내용입니다. token [REDACTED]", offset: 0, next_offset: null, truncated_source: false, real_path: null,
  frontmatter: { name: "handoff", description: "현재 대화를 다음 세션이 이어받을 인계 문서로 작성한다." }, meta: {}, masked: 2,
  warnings: ["깨진 참조: gone.md"], layer_label: "사용자 전역",
  counterparts: {
    items: [{ id: "cccccccccccccc", name: "GEMINI.md", engine: "antigravity", hgroup: "antigravity", label: "Antigravity", present: false, path: null }],
    concerns: [{ hgroup: "codex", engine: "codex", label: "Codex", concern: "skill", project: "", total: 1 }],
  },
};
const groupDetail = {
  id: "claude", label: "Claude 하네스", kind: "main", blurb: "Claude Code 전역 설정", ...counts(330, 1, 2), exists: true,
  concerns: [
    { id: "instruction", label: "지침", ...counts(2), exists: true }, { id: "skill", label: "스킬", ...counts(290), exists: true },
    { id: "agent", label: "에이전트·커맨드", ...counts(2, 2), exists: false },
  ],
  layers: [
    { id: "user", label: "사용자 전역", note: "엔진 CLI 가 사용자 단위로 읽는 설정", order: 1, evidence: "external", applies: true, ...counts(328), concerns: { instruction: 2, skill: 290 } },
    { id: "account", label: "따까리 계정 폴더", note: "계정마다 CLAUDE_CONFIG_DIR", order: 2, evidence: "code", applies: true, ...counts(0), concerns: {} },
    { id: "project", label: "프로젝트", note: "작업 디렉터리의 프로젝트 파일", order: 3, evidence: "external", applies: true, ...counts(0), concerns: {},
      link: { group: "projects", label: "프로젝트별 하네스에서 보기", total: 30, projects: 13 } },
    { id: "session", label: "세션 주입(따까리)", note: "따까리가 Run 마다 얹는다", order: 4, evidence: "code", applies: true, ...counts(0), concerns: {},
      injection: [{ id: "claude_flag", title: "--append-system-prompt 로 합본 전달", phase: "delivery", applies: true, evidence: "code", condition: "", item_id: null, source: "agents/claude.py" }] },
  ],
  notes: [],
};
const projects = {
  total: 2, scanned: 5, company: 1, without_harness: ["projects/bare", "projects/games"],
  projects: [
    { key: "hyperez/ezwork", name: "ezwork", container: "hyperez", pool: "company", ...counts(3), engines: { claude: 2, codex: 1 }, concerns: { instruction: 3 } },
    { key: "projects/aip", name: "aip", container: "projects", pool: "personal", ...counts(8, 0, 1), engines: { claude: 3, codex: 3, shared: 2 }, concerns: { instruction: 6 } },
  ],
};
const projectRow = { ...row, id: "pppppppppppppp", name: "CLAUDE.md", category: "instruction", scope: "project", hgroup: "projects", concern: "instruction", layer: "root", project: "projects/aip", pool: "personal", group: "projects/aip" };
const projectDetail = {
  key: "projects/aip", name: "aip", pool: "personal", ...counts(2),
  engines: [
    { id: "claude", label: "Claude", ...counts(1), concerns: [{ id: "instruction", label: "지침", total: 1, items: [projectRow], truncated: false }] },
    { id: "codex", label: "Codex", ...counts(1), concerns: [{ id: "instruction", label: "지침", total: 1, items: [{ ...projectRow, id: "qqqqqqqqqqqqqq", name: "AGENTS.md", engine: "codex", layer: "nested" }], truncated: false }] },
  ],
};
const layers = {
  session: "lead", session_label: "기획", engine: "claude", pool: "personal", prompt_chars: 16657, applied: 2, total: 3, external: 1, notes: ["레이어 본문은 실제 주입 함수가 만든 것이다."],
  layers: [
    { order: 1, id: "system_note", title: "기본 안내", origin: "code", source: "runs/manager.py SYSTEM_NOTE", applies: true, condition: "", evidence: "code", phase: "prompt", chars: 925, preview: "You are running unattended", item_id: "dddddddddddddd" },
    { order: 2, id: "common_instructions", title: "사용자 공통 지침", origin: "file", source: "~/.ttakkari/harness/instructions.md", applies: false, condition: "비어 있거나 파일 없음: 합쳐지지 않는다", evidence: "code", phase: "prompt", chars: 0, preview: "", item_id: null },
    { order: 3, id: "claude_user_md", title: "~/.claude/CLAUDE.md", origin: "cli", source: "Claude Code 가 로드", applies: true, condition: "", evidence: "external", phase: "load", chars: 0, preview: "", item_id: "eeeeeeeeeeeeee" },
  ],
};

function Where() {
  const l = useLocation();
  return <output data-testid="where">{l.pathname}{l.search}</output>;
}
function mount(path = "/harness") {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}><HarnessPage /><Where /></MemoryRouter>
  </QueryClientProvider>);
}
const where = () => screen.getByTestId("where").textContent ?? "";
beforeEach(() => {
  h.summary.mockResolvedValue(summary);
  h.search.mockResolvedValue({ total: 2, items: [row, missing], next_cursor: null, facets: { groups: [] } });
  h.item.mockResolvedValue(detail);
  h.layers.mockResolvedValue(layers);
  h.group.mockResolvedValue(groupDetail);
  h.projects.mockResolvedValue(projects);
  h.project.mockResolvedValue(projectDetail);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });


// Search is an auxiliary, URL-backed view. The tree/session navigation exits it;
// a later header search must start without invisible restrictions.
const scoped = "find=1&q=handoff&fg=muse&warn=1&item=aaaaaaaaaaaaaa";
const searchState = () => new URLSearchParams(where().split("?")[1] ?? "");
const exitCases = [
  ["home", "claude", /전체 하네스/, null],
  ["group", "claude", /Codex\s*18/, "codex"],
  ["concern", "claude", /지침\s*2/, "claude"],
  ["session", "ttakkari", /세션별 레이어/, "ttakkari"],
  ["project", "projects", /aip\s*8/, "projects"],
] as const;

async function checkFreshSearch(expectedGroup: string | null) {
  await waitFor(() => {
    expect(searchState().get("g")).toBe(expectedGroup);
    expect(screen.queryByRole("searchbox", { name: "하네스 검색" })).toBeNull();
  });
  const exitedState = searchState();
  const headerSearch = screen.getByRole("button", { name: "검색" });
  h.search.mockClear();
  fireEvent.click(headerSearch);
  const chips = await screen.findByRole("group", { name: "그룹 범위" });
  await waitFor(() => expect(h.search).toHaveBeenCalled());
  expect(h.search).toHaveBeenLastCalledWith({ q: undefined, hgroup: undefined, warned: undefined, cursor: 0 });
  expect(within(chips).getByRole("button", { name: "전체" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.queryByText("경고 있는 항목만")).toBeNull();
  for (const key of ["find", "q", "fg", "warn", "item"]) expect(exitedState.get(key), key).toBeNull();
}

it.each(exitCases)("%s tree exit clears all auxiliary search state", async (_label, group, accessibleName, expectedGroup) => {
  mount(`/harness?g=${group}&${scoped}`);
  await waitFor(() => expect(h.search).toHaveBeenCalledWith({ q: "handoff", hgroup: "muse", warned: true, cursor: 0 }));
  const tree = await screen.findByRole("navigation", { name: "하네스 그룹" });
  fireEvent.click(await within(tree).findByRole("button", { name: accessibleName }));
  await checkFreshSearch(expectedGroup);
});

it("header exit is the canonical unfiltered reopen control", async () => {
  mount(`/harness?g=claude&${scoped}`);
  await waitFor(() => expect(h.search).toHaveBeenCalledWith({ q: "handoff", hgroup: "muse", warned: true, cursor: 0 }));
  fireEvent.click(screen.getByRole("button", { name: "검색" }));
  await checkFreshSearch("claude");
});

it("session chip in a search detail exits search", async () => {
  mount(`/harness?g=claude&${scoped}`);
  await waitFor(() => expect(h.search).toHaveBeenCalledWith({ q: "handoff", hgroup: "muse", warned: true, cursor: 0 }));
  fireEvent.click(await screen.findByRole("button", { name: "기획", exact: true }));
  await checkFreshSearch("ttakkari");
});

// Old bookmarked routes can already contain orphaned filters from the prior UI.
it("a normal header search from a stale non-search URL starts unfiltered", async () => {
  mount("/harness?g=claude&fg=muse&warn=1");
  await screen.findByRole("navigation", { name: "하네스 그룹" });
  fireEvent.click(screen.getByRole("button", { name: "검색" }));
  const chips = await screen.findByRole("group", { name: "그룹 범위" });
  await waitFor(() => expect(h.search).toHaveBeenCalled());
  expect(h.search).toHaveBeenLastCalledWith({ q: undefined, hgroup: undefined, warned: undefined, cursor: 0 });
  expect(within(chips).getByRole("button", { name: "전체" }).getAttribute("aria-pressed")).toBe("true");
});

it("the home warnings panel searches all groups, even from a stale non-search URL", async () => {
  h.summary.mockResolvedValue({...summary, warning_total: 3});
  mount("/harness?fg=muse&warn=1");
  fireEvent.click(await screen.findByRole("button", { name: /경고 보기/ }));
  fireEvent.click(await screen.findByRole("button", { name: "경고 있는 항목 전체 검색" }));
  const chips = await screen.findByRole("group", { name: "그룹 범위" });
  await waitFor(() => expect(h.search).toHaveBeenCalled());
  expect(h.search).toHaveBeenLastCalledWith({ q: undefined, hgroup: undefined, warned: true, cursor: 0 });
  expect(within(chips).getByRole("button", { name: "전체" }).getAttribute("aria-pressed")).toBe("true");
});
