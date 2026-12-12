import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { listArtcraftOutputs, listArtcraftTasks } from "../../../api/client";
import type { ArtcraftCategory } from "../../../api/artcraftTypes";
import { useForegroundResync } from "../../../hooks/useForegroundResync";
import { PageHeader } from "../../../shell/PageHeader";
import { Icon } from "../../../ui/Icon";
import { ArtifactViewerHost, useArtifactViewer } from "../../viewer";
import { ErrorState, ListSkeleton } from "../../viewer/screenStates";
import { OutputFollowup } from "./OutputFollowup";
import { CategoryGlyph, MaturityBadge, OutputGrid, TaskRow, findCategory, isActive, useCatalog } from "./shared";

/** 범주 타일. 첫 시선이라 아이콘·이름·한 줄 설명만 두고, 바로 쓸 수 있는 범주의 배지는 생략한다(예외인 제한·실험만 표시). 담당 앱은 범주 화면에 있다. */
function CategoryCard({ category }: { category: ArtcraftCategory }) {
  const exception = category.maturity && category.maturity.level !== "ready";
  return (
    <li>
      <Link className="acw-card" to={`/artcraft/c/${category.id}`} title={(category.apps ?? []).map((a) => a.title).join(" · ") || undefined}>
        <CategoryGlyph category={category} />
        <span className="acw-card__text">
          <span className="acw-card__title">{category.title}</span>
          {!category.tagline.startsWith(category.title) && <span className="acw-card__tag">{category.tagline}</span>}
          {exception && <span className="acw-card__foot"><MaturityBadge category={category} /></span>}
        </span>
      </Link>
    </li>
  );
}

/** 4장까지는 한 줄(한두 장짜리 그룹이 전체 폭으로 늘어나지 않게 최소 3칸 폭), 그 이상은 마지막 줄에 한 장만 남지 않게 줄 수를 먼저 정하고 나눈다. */
function columnsFor(count: number): number {
  if (count <= 4) return Math.max(count, 3);
  return Math.ceil(count / Math.ceil(count / 4));
}

/** ArtCraft 허브: 진행 중 작업 → 범주 카드(이미지·영상·소리·문서·도면) → 최근 작업물·작업. */
export function HubScreen() {
  const qc = useQueryClient();
  const viewer = useArtifactViewer();
  const catalog = useCatalog();
  useForegroundResync(() => { void qc.invalidateQueries({ queryKey: ["artcraft"] }); });
  const tasks = useQuery({ queryKey: ["artcraft", "tasks", { scope: "hub" }], queryFn: () => listArtcraftTasks({ limit: 12 }), refetchInterval: 5000 });
  const outputs = useQuery({ queryKey: ["artcraft", "outputs", { scope: "hub" }], queryFn: () => listArtcraftOutputs({ limit: 6 }), staleTime: 15_000 });
  // 서버가 일부 필드를 빼고 응답해도(배포 순서 차이, 빈 응답) 화면이 죽지 않게 배열은 모두 기본값을 둔다.
  const taskItems = Array.isArray(tasks.data?.items) ? tasks.data.items : [];
  const outputItems = Array.isArray(outputs.data?.items) ? outputs.data.items : [];
  const sections = Array.isArray(catalog.data?.sections) ? catalog.data.sections : [];
  const active = taskItems.filter((t) => isActive(t.state));
  const recent = taskItems.filter((t) => !isActive(t.state)).slice(0, 5);
  const data = catalog.data;

  return (
    <div className="tk-screen">
      <PageHeader
        title="ArtCraft"
        actions={<Link className="tk-button tk-button--ghost tk-button--sm" to="/artcraft/manage"><Icon name="settings" /><span>관리</span></Link>}
      />
      <ArtifactViewerHost followup={viewer.current ? <OutputFollowup artifactId={viewer.current} /> : undefined}>
        <div className="tk-screen__body">
          <div className="tk-container tk-container--lg">
            <div className="ac acw-hub">
              <p className="ac-note">하고 싶은 일을 고르고 말로 맡기면, 에이전트가 ArtCraft 앱으로 작업해 결과 파일을 돌려줘요.</p>
              {data && !data.available && (
                <p className="tk-error" role="alert"><Icon name="warning" /> ArtCraft 저장소를 쓸 수 없어서 작업을 시킬 수 없어요{data.unavailable_reason ? ` · ${data.unavailable_reason}` : ""}</p>
              )}
              {active.length > 0 && (
                <section className="acw-section" aria-label="진행 중 작업">
                  <h2 className="acw-section__title"><span className="tk-dot tk-dot--live" aria-hidden="true" /> 진행 중 {active.length}</h2>
                  <ul className="acw-tasks">{active.map((t) => <TaskRow key={t.id} task={t} category={findCategory(data, t.category)} />)}</ul>
                </section>
              )}
              {catalog.isPending ? <ListSkeleton label="작업 범주를 불러오는 중" rows={4} />
                : catalog.isError ? <ErrorState what="작업 범주" error={catalog.error} onRetry={() => void catalog.refetch()} />
                  : sections.map((section) => (
                    <section className="acw-section" key={section.id} aria-label={section.title}>
                      <h2 className="acw-section__title">{section.title}</h2>
                      <ul className="acw-cards" style={{ "--acw-cols": columnsFor(Array.isArray(section.categories) ? section.categories.length : 0) } as CSSProperties}>
                        {(Array.isArray(section.categories) ? section.categories : []).map((id) => {
                          const category = findCategory(data, id);
                          return category ? <CategoryCard key={id} category={category} /> : null;
                        })}
                      </ul>
                    </section>
                  ))}
              {outputItems.length > 0 && (
                <section className="acw-section" aria-label="최근 작업물">
                  <h2 className="acw-section__title">최근 작업물</h2>
                  <OutputGrid items={outputItems} onOpen={viewer.open} showTask strip />
                </section>
              )}
              {recent.length > 0 && (
                <section className="acw-section" aria-label="최근 작업">
                  <h2 className="acw-section__title">최근 작업</h2>
                  <ul className="acw-tasks">{recent.map((t) => <TaskRow key={t.id} task={t} category={findCategory(data, t.category)} />)}</ul>
                </section>
              )}
            </div>
          </div>
        </div>
      </ArtifactViewerHost>
    </div>
  );
}
