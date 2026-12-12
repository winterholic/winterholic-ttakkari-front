import { useMemo, useState } from "react";
import type { PmsTask } from "../../api/types";
import { StatusPill } from "./shared";

export function dependencyNeighbors(tasks: PmsTask[], id: string) {
  const byId = new Map(tasks.map(t => [t.id, t]));
  const task = byId.get(id);
  if (!task) return { before: [], after: [], missing: [] };
  return {
    before: task.predecessors.flatMap(p => { const t = byId.get(p); return t ? [t] : []; }),
    after: tasks.filter(t => t.predecessors.includes(id)),
    missing: task.predecessors.filter(p => !byId.has(p)),
  };
}

export function DependencyFocus({ tasks }: { tasks: PmsTask[] }) {
  const [selected, setSelected] = useState("");
  const linked = useMemo(() => {
    const ids = new Set(tasks.flatMap(t => t.predecessors.length ? [t.id, ...t.predecessors] : []));
    return tasks.filter(t => ids.has(t.id));
  }, [tasks]);
  if (!linked.length) return null;
  const current = linked.find(t => t.id === selected) ?? linked[0];
  const { before, after, missing } = dependencyNeighbors(tasks, current.id);
  const column = (items: PmsTask[], empty: string) => items.length ? <ul className="pms-rows">{items.map(t => <li key={t.id}>
    <button type="button" className="pms-row project-dependency__node" onClick={() => setSelected(t.id)}>
      <span className="pms-row__wbs">{t.wbs}</span>
      <span className="pms-row__body"><span className="pms-row__title">{t.title}</span><StatusPill status={t.status} /></span>
    </button>
  </li>)}</ul> : <p className="pms-muted">{empty}</p>;
  return <section className="pms-panel">
    <header className="pms-panel__head"><h2>선행관계 탐색</h2><span className="pms-hint">연결된 작업 {linked.length}개</span></header>
    <label className="pms-hint" htmlFor="project-dependency-focus">기준 작업</label>
    <select id="project-dependency-focus" className="tk-input" value={current.id} onChange={e => setSelected(e.target.value)}>
      {linked.map(t => <option key={t.id} value={t.id}>{t.wbs} · {t.title}</option>)}
    </select>
    <div className="project-dependency">
      <div><h3>직접 선행 · {before.length}</h3>{column(before, "등록된 선행 없음")}</div>
      <div className="project-dependency__center"><h3>기준 작업</h3><strong>{current.wbs} · {current.title}</strong><StatusPill status={current.status} /></div>
      <div><h3>직접 후속 · {after.length}</h3>{column(after, "등록된 후속 없음")}</div>
    </div>
    {missing.length > 0 && <p className="pms-text-warning">현재 목록에서 확인할 수 없는 선행 작업 {missing.length}개</p>}
    <p className="pms-hint">직접 등록된 의존성만 표시하며, 실제 실행 순서나 코드 의존성을 확정하지 않아요. 연결 작업을 누르면 해당 작업 중심으로 이동합니다.</p>
  </section>;
}
