import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { BudgetCard, Overview } from "../features/collector/Overview";
import { Deliveries } from "../features/collector/Deliveries";
import { Review } from "../features/collector/Review";
import { Missions } from "../features/collector/Missions";
import { RunsPanel, SourcesPanel } from "../features/kb/Collection";
import { QualityPanel } from "../features/kb/Quality";
import { PageHeader } from "../shell/PageHeader";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { TabList } from "../ui/Tabs";
import { useQuery } from "@tanstack/react-query";
import { collectBudgets } from "../api/collector";
import { CollectionErrorNotice } from "../features/collector/CollectionErrorNotice";
import "../features/kb/kb.css";
import "../features/collector/collector.css";

type View = "overview" | "sources" | "runs" | "review" | "quality";
const OPERATIONS_VIEWS: { id: Exclude<View, "review">; label: string }[] = [
  { id: "overview", label: "운영 현황" },
  { id: "sources", label: "출처 관리" },
  { id: "runs", label: "실행·전달 진단" },
  { id: "quality", label: "품질 기준·한도" },
];

function QualityAndLimits() {
  const budget = useQuery({ queryKey: ["kb-collect-budgets"], queryFn: () => collectBudgets(), refetchInterval: 30000 });
  return <section className="kb-results" aria-label="품질과 한도">
    {budget.isPending && <p role="status">한도를 읽는 중</p>}
    {budget.isError && <div className="kb-error"><CollectionErrorNotice error={budget.error} /><Button onClick={() => void budget.refetch()}>다시 시도</Button></div>}
    {budget.data && <BudgetCard budget={budget.data} />}
    <QualityPanel />
  </section>;
}

/**
 * Intent is the primary task. Source administration remains available in advanced controls.
 */
export function CollectPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const requestedView = params.get("view");
  const operationalView = OPERATIONS_VIEWS.find((candidate) => candidate.id === requestedView);
  const view: View = requestedView === "review" ? "review" : operationalView?.id ?? "overview";
  const area = requestedView === "review" ? "review" : operationalView ? "operations" : "projects";
  const update = useCallback((values: Record<string, string | null>) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(values)) { if (v) next.set(k, v); else next.delete(k); }
      return next;
    });
  }, [setParams]);
  return <div className="tk-screen">
    <PageHeader title="수집 관리" actions={
      <button type="button" className="tk-icon-button" aria-label="다시 읽기" onClick={() => void queryClient.invalidateQueries({ predicate: (qy) => /^(kb-collect|collection-mission)/.test(String(qy.queryKey[0])) })}><Icon name="retry" /></button>
    } />
    <div className="tk-screen__body"><div className="tk-container tk-container--lg kb-page collect-page">
      <TabList label="수집 관리 영역" idPrefix="collect-area" panelId="collect-panel" value={area}
        items={[{ id: "projects", label: "프로젝트·자료" }, { id: "review", label: "자료·품질 검토" }, { id: "operations", label: "운영·진단" }]}
        onChange={(id) => update({ view: id === "projects" ? null : id === "review" ? "review" : area === "operations" ? view : "overview" })} />
      <div role="tabpanel" id="collect-panel" aria-labelledby={`collect-area-${area}`} className="mission-panel">
      {area === "projects" && <Missions />}
      {area === "review" && <Review />}
      {area === "operations" && <section className="mission-operations" aria-label="운영과 진단">
        <p className="kb-note">자동 수집, 출처, 실행·전달, 품질 기준과 한도를 관리합니다.</p>
        <TabList label="운영·진단 화면" idPrefix="collect-ops" panelId="collect-ops-panel" value={view} items={OPERATIONS_VIEWS} onChange={(id) => update({ view: id })} />
        <div role="tabpanel" id="collect-ops-panel" aria-labelledby={`collect-ops-${view}`} className="mission-panel">
        {view === "overview" && <Overview />}
        {view === "sources" && <SourcesPanel />}
        {view === "runs" && <><RunsPanel /><Deliveries /></>}
        {view === "quality" && <QualityAndLimits />}
        </div>
      </section>}
      </div>
    </div></div>
  </div>;
}
