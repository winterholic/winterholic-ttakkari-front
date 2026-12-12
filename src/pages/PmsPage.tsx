import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { listPmsNotes, listPmsTasks } from "../api/client";
import type { PmsProject, PmsTask } from "../api/types";
import { Board } from "../features/pms/Board";
import { DependencyFocus } from "../features/pms/DependencyFocus";
import { Dashboard } from "../features/pms/Dashboard";
import { Notes } from "../features/pms/Notes";
import { ProjectFrame } from "../features/pms/ProjectFrame";
import { ProjectGoals } from "../features/pms/ProjectGoals";
import { ProjectList } from "../features/pms/ProjectList";
import { KEYS, StatusPill } from "../features/pms/shared";
import { ErrorState, ListSkeleton } from "../features/viewer/screenStates";
import "../features/pms/pms.css";

const TABS = ["dashboard", "plan", "activity", "context", "board", "notes", "stats"] as const;
type Tab = (typeof TABS)[number];

export function PmsListPage() {
  return <ProjectList base="pms" />;
}

function TaskRows({ tasks, projectId, tree = false }: { tasks: PmsTask[]; projectId: string; tree?: boolean }) {
  return <ul className="pms-rows">{tasks.map((task) => (
    <li key={task.id}>
      <Link className="pms-row" to={`/wbs/${projectId}/table`}>
        <span className="pms-row__wbs" style={tree ? { paddingInlineStart: `${Math.min(task.depth, 7) * 0.75}rem` } : undefined}>{task.wbs}</span>
        <span className="pms-row__body">
          <span className="pms-row__title">{task.title}</span>
          <span className="pms-row__meta"><StatusPill status={task.status} />{task.assignee && <span>{task.assignee}</span>}</span>
        </span>
      </Link>
    </li>
  ))}</ul>;
}

/** 관제용 읽기 모델. 저장된 계획 상태와 실제 실행/완료 증거를 혼동하지 않는다. */
export function ProjectOverview({ project }: { project: PmsProject }) {
  const tasksQuery = useQuery({
    queryKey: KEYS.tasks(project.id), queryFn: () => listPmsTasks(project.id),
    refetchInterval: 30_000,
  });
  const notesQuery = useQuery({
    queryKey: KEYS.notes(project.id), queryFn: () => listPmsNotes(project.id),
    refetchInterval: 30_000,
  });
  if (tasksQuery.isError) return <ErrorState error={tasksQuery.error} what="작업 계획" onRetry={() => void tasksQuery.refetch()} />;
  if (notesQuery.isError) return <ErrorState error={notesQuery.error} what="프로젝트 기록" onRetry={() => void notesQuery.refetch()} />;
  if (!tasksQuery.data || !notesQuery.data) return <ListSkeleton rows={4} label="프로젝트 현황을 불러오는 중" />;
  const tasks = tasksQuery.data.tasks;
  const notes = notesQuery.data.notes;
  const roots = tasks.filter((task) => task.depth === 0);
  const leaves = tasks.filter((task) => !task.has_children);
  const active = leaves.filter((task) => task.status === "doing" || task.status === "review");
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const candidates = leaves.filter((task) => task.status === "todo" && task.predecessors.every((id) => byId.get(id)?.status === "done"));
  const issues = notes.filter((note) => note.status === "open" && note.kind !== "note");
  const activity = [
    ...tasks.map((task) => ({ id: task.id, title: task.title, at: task.updated_at, label: "작업 기록 갱신", href: `/wbs/${project.id}/table` })),
    ...notes.map((note) => ({ id: note.id, title: note.title, at: note.updated_at, label: "메모·이슈 갱신", href: `/pms/${project.id}/notes` })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 8);
  return (
    <div className="pms-dash">
      <section className="pms-panel">
        <header className="pms-panel__head"><h2>프로젝트 목적</h2></header>
        <p className="pms-lead">{project.description || "등록된 프로젝트 설명이 없어요."}</p>
        <p className="pms-hint">아래 기획 목표 및 Run 기록과 별도로 유지되는 프로젝트 설명입니다.</p>
      </section>
      <ProjectGoals projectId={project.id} />
      <section className="pms-panel">
        <header className="pms-panel__head"><h2>현재 계획의 주요 범위</h2><Link className="tk-link" to={`/pms/${project.id}/plan`}>전체 계획</Link></header>
        <p className="pms-lead">완료로 기록된 주요 범위 {roots.filter((task) => task.status === "done").length} / {roots.length}</p>
        {roots.length ? <TaskRows tasks={roots} projectId={project.id} /> : <p className="pms-muted">등록된 계획이 없어요.</p>}
      </section>
      <div className="pms-dash__grid">
        <section className="pms-panel">
          <header className="pms-panel__head"><h2>진행·검토로 기록된 작업</h2><span className="pms-panel__count">{active.length}건</span></header>
          {active.length ? <TaskRows tasks={active.slice(0, 8)} projectId={project.id} /> : <p className="pms-muted">진행·검토로 기록된 작업이 없어요.</p>}
          <p className="pms-hint">실행 중인 에이전트의 실시간 상태가 아닙니다.</p>
        </section>
        <section className="pms-panel">
          <header className="pms-panel__head"><h2>다음 작업 후보</h2><span className="pms-panel__count">{candidates.length}건</span></header>
          {candidates.length ? <TaskRows tasks={candidates.slice(0, 8)} projectId={project.id} /> : <p className="pms-muted">등록된 직접 선행 작업을 충족한 대기 작업이 없어요.</p>}
          <p className="pms-hint">직접 선행관계만 기준으로 표시하며 실행 가능 여부나 우선순위를 확정하지 않아요.</p>
        </section>
        <section className="pms-panel">
          <header className="pms-panel__head"><h2>열린 문제와 위험</h2><Link className="tk-link" to={`/pms/${project.id}/notes`}>모두 보기</Link></header>
          {issues.length ? <ul className="pms-rows">{issues.slice(0, 8).map((note) => <li key={note.id}><Link className="pms-row" to={`/pms/${project.id}/notes`}><span className="pms-row__body"><span className="pms-row__title">{note.title}</span><span className="pms-row__meta">{note.kind === "risk" ? "리스크" : "이슈"}</span></span></Link></li>)}</ul> : <p className="pms-muted">열린 이슈·리스크 기록이 없어요.</p>}
        </section>
        <section className="pms-panel">
          <header className="pms-panel__head"><h2>최근 기록 갱신</h2></header>
          {activity.length ? <ul className="pms-rows">{activity.map((item) => <li key={item.label + item.id}><Link className="pms-row" to={item.href}><span className="pms-row__body"><span className="pms-row__title">{item.title}</span><span className="pms-row__meta">{item.label} · <time dateTime={item.at}>{new Date(item.at).toLocaleString("ko-KR")}</time></span></span></Link></li>)}</ul> : <p className="pms-muted">갱신 기록이 없어요.</p>}
          <p className="pms-hint">각 항목의 마지막 수정 시각이며, 변경 이력 전체나 실제 코드 검증 시각은 아닙니다.</p>
        </section>
      </div>
    </div>
  );
}

function PlanView({ project }: { project: PmsProject }) {
  const query = useQuery({ queryKey: KEYS.tasks(project.id), queryFn: () => listPmsTasks(project.id), refetchInterval: 30_000 });
  if (query.isPending) return <ListSkeleton rows={4} label="계획을 불러오는 중" />;
  if (query.isError) return <ErrorState error={query.error} what="계획" onRetry={() => void query.refetch()} />;
  const tasks = query.data.tasks;
  return <div className="pms-dash">
    <DependencyFocus tasks={tasks} />
    <section className="pms-panel">
      <header className="pms-panel__head"><h2>현재 작업 계획</h2><span className="pms-hint">{tasks.length}개 노드</span></header>
      <p className="pms-hint">현재 계획의 계층을 보여줍니다. 순서나 완료율은 실행 명령 또는 목표 완료 증거가 아닙니다.</p>
      <nav className="project-tool-links" aria-label="상세 계획 도구">
        <Link className="tk-link" to={`/wbs/${project.id}/table`}>트리 편집·내보내기</Link>
        <Link className="tk-link" to={`/wbs/${project.id}/gantt`}>간트</Link>
        <Link className="tk-link" to={`/pms/${project.id}/board`}>칸반</Link>
      </nav>
      {tasks.length ? <TaskRows tasks={tasks} projectId={project.id} tree /> : <p className="pms-muted">등록된 계획이 없어요.</p>}
    </section>
  </div>;
}

function ActivityView({ project }: { project: PmsProject }) {
  const tasks = useQuery({ queryKey: KEYS.tasks(project.id), queryFn: () => listPmsTasks(project.id), refetchInterval: 30_000 });
  const notes = useQuery({ queryKey: KEYS.notes(project.id), queryFn: () => listPmsNotes(project.id), refetchInterval: 30_000 });
  const activity = [
    ...(tasks.data?.tasks ?? []).map(t => ({ id: t.id, title: t.title, at: t.updated_at, kind: "작업 기록", href: `/wbs/${project.id}/table` })),
    ...(notes.data?.notes ?? []).map(n => ({ id: n.id, title: n.title, at: n.updated_at, kind: "메모·이슈", href: `/pms/${project.id}/notes` })),
  ].sort((a,b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 30);
  return <div className="pms-dash">
    <ProjectGoals projectId={project.id} view="activity" />
    <section className="pms-panel">
      <header className="pms-panel__head"><h2>최근 계획·메모 갱신</h2><Link className="tk-link" to={`/pms/${project.id}/notes`}>전체 메모</Link></header>
      {tasks.isPending || notes.isPending ? <ListSkeleton rows={3} label="변경 기록을 불러오는 중" /> :
        tasks.isError || notes.isError ? <ErrorState error={tasks.error ?? notes.error} what="변경 기록" onRetry={() => { void tasks.refetch(); void notes.refetch(); }} /> :
        activity.length ? <ul className="pms-rows">{activity.map(item => <li key={item.kind + item.id}>
          <Link className="pms-row" to={item.href}><span className="pms-row__body"><span className="pms-row__title">{item.title}</span>
            <span className="pms-row__meta">{item.kind} · <time dateTime={item.at}>{new Date(item.at).toLocaleString("ko-KR")}</time></span>
          </span></Link>
        </li>)}</ul> : <p className="pms-muted">갱신 기록이 없어요.</p>}
      <p className="pms-hint">최근 30개 항목의 마지막 수정 기록이며, 모든 변경 이력을 포함하지 않아요.</p>
    </section>
  </div>;
}

export function PmsProjectPage() {
  const { projectId = "", tab } = useParams();
  const current: Tab = TABS.find((t) => t === tab) ?? "dashboard";
  return (
    <ProjectFrame
      base="pms"
      projectId={projectId}
      tab={current}
      tabs={(p) => [
        { id: "dashboard", label: "개요", icon: "gauge" },
        { id: "plan", label: "계획", icon: "wbs" },
        { id: "activity", label: "활동", icon: "history" },
        { id: "context", label: "맥락", icon: "memo" },
        ...(current === "board" ? [{ id: "board", label: "칸반", icon: "kanban" as const }] : []),
        ...(current === "notes" ? [{ id: "notes", label: "이슈·리스크", icon: "warning" as const, count: p.open_notes }] : []),
        ...(current === "stats" ? [{ id: "stats", label: "상세 통계", icon: "gauge" as const }] : []),
      ]}
    >
      {(p) => <>
        <nav className="project-tool-links" aria-label="프로젝트 상세 도구">
          <Link className="tk-link" to={`/pms/${p.id}/notes`}>이슈·리스크</Link>
          <Link className="tk-link" to={`/pms/${p.id}/stats`}>상세 통계</Link>
        </nav>
        {current === "plan" ? <PlanView project={p} /> : current === "activity" ? <ActivityView project={p} /> : current === "context" ? <ProjectGoals projectId={p.id} view="context" /> : current === "board" ? <Board project={p} /> : current === "notes" ? <Notes project={p} /> : current === "stats" ? <Dashboard project={p} /> : <ProjectOverview project={p} />}
      </>}
    </ProjectFrame>
  );
}
