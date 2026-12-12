import { useState } from "react";
import { useSearchParams } from "react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listFiles, registerArtifact, searchFiles } from "../api/client";
import type { FileEntry, UUID, WorkspaceOut } from "../api/types";
import { ApiError } from "../api/client";
import { errorText } from "../features/viewer/api";
import { ArtifactViewerHost } from "../features/viewer/ArtifactViewerHost";
import { useDebounced } from "../features/viewer/hooks";
import { formatSize, formatWhen, glyphTypeForFilename } from "../features/viewer/kinds";
import { EmptyState, ErrorState, ListSkeleton } from "../features/viewer/screenStates";
import { useArtifactViewer } from "../features/viewer/useArtifactViewer";
import { useDefaultWorkspace } from "../features/workspace/useDefaultWorkspace";
import { PathText, TransferPanel, shortPath } from "../features/transfer/TransferPanel";
import { PageHeader } from "../shell/PageHeader";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { TabList } from "../ui/Tabs";

/** 백엔드 오류 코드 → 사람 말. 모르는 코드는 서버 메시지를 그대로 보여 준다. */
const REGISTER_ERRORS: Record<string, string> = {
  outside_root: "허용된 위치 밖의 경로예요. 서버에 허용된 루트 안의 폴더를 입력해 주세요.",
};

export function FilesPage() {
  const [params, setParams] = useSearchParams();
  // 폰에서 주로 쓰는 건 보내기라 기본 탭이 보내기다.
  const tab = params.get("tab") === "find" ? "find" : "send";
  const wsQuery = useDefaultWorkspace();
  const ws: WorkspaceOut | undefined = wsQuery.data;
  const path = params.get("path") ?? ".";
  const showHidden = params.get("hidden") === "1";
  const [text, setText] = useState("");
  const q = useDebounced(text.trim(), 300);

  const setNav = (patch: Record<string, string | null>) =>
    setParams((p) => {
      const next = new URLSearchParams(p);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) next.delete(k);
        else next.set(k, v);
      }
      return next;
    });

  const listing = useQuery({
    queryKey: ["files", ws?.id, path, showHidden],
    queryFn: () => listFiles(ws!.id, path, showHidden),
    enabled: Boolean(ws) && q === "" && tab === "find",
    placeholderData: keepPreviousData,
  });
  const found = useQuery({
    queryKey: ["file-search", ws?.id, q],
    queryFn: () => searchFiles(ws!.id, q),
    enabled: Boolean(ws) && q !== "" && tab === "find",
    // 검색어가 바뀌는 동안 이전 결과를 둔다(보관함과 같은 깜빡임 방지).
    placeholderData: keepPreviousData,
  });

  return (
    <div className="tk-screen">
      <PageHeader title="파일" meta={tab === "find" ? (ws?.name ?? "내 컴퓨터에서 찾기") : "폰의 사진과 파일을 이 컴퓨터로 보내요"} />
      <ArtifactViewerHost>
        <div className="tk-screen__body">
          <div className="tk-container tk-container--sm files-page__content">
            <TabList className="files-tabs" label="파일" idPrefix="files-tab" panelId="files-panel" value={tab} onChange={(id) => setNav({ tab: id === "find" ? "find" : null })}
              items={[{ id: "send", label: "보내기" }, { id: "find", label: "찾기" }]} />
            <div id="files-panel" role="tabpanel" aria-labelledby={`files-tab-${tab}`} className="files-panel">
            {tab === "send" && <TransferPanel />}
            {tab === "find" && wsQuery.isPending && <ListSkeleton rows={4} label="워크스페이스를 불러오는 중" />}
            {tab === "find" && wsQuery.isError && <ErrorState error={wsQuery.error} what="워크스페이스" onRetry={() => void wsQuery.refetch()} />}
            {tab === "find" && ws && (
              <>
                <div className="tk-filterbar" role="search">
                  <div className="tk-filterbar__row">
                    <span className="tk-input-wrap">
                      <Icon name="search" />
                      <input className="tk-input" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="파일 이름으로 찾기" aria-label="파일 이름 검색" />
                    </span>
                    <button className="tk-chip" type="button" aria-pressed={showHidden} onClick={() => setNav({ hidden: showHidden ? null : "1" })}><Icon name="eye" />숨김 파일</button>
                  </div>
                  {q === "" && <Breadcrumb ws={ws} path={path} onGo={(p) => setNav({ path: p === "." ? null : p })} />}
                  <p className="tk-filterbar__count" role="status">
                    {q !== "" ? (found.isSuccess ? `${found.data.length}개 찾음 · 이름 기준` : "") : listing.isSuccess ? `${listing.data.entries.length}개 항목` : ""}
                  </p>
                </div>

                {q !== "" ? (
                  <FileResults query={found} wsId={ws.id} showPath empty={<EmptyState icon="folder-search" title="허용된 위치에서 못 찾았어요">검색어를 바꿔 보세요. 허용된 위치 밖과 인증 정보 파일은 결과에 나오지 않아요.</EmptyState>} onRetry={() => void found.refetch()} onOpenDir={() => {}} />
                ) : (
                  <FileResults
                    query={listing}
                    wsId={ws.id}
                    entriesOf={(d) => d.entries}
                    empty={<EmptyState icon="folder-open" art="state-empty" artSize="sm" title="이 폴더는 비어 있어요">{showHidden ? "숨김 파일까지 봐도 비어 있어요." : "숨김 파일은 위의 숨김 파일 칩으로 볼 수 있어요."}</EmptyState>}
                    onRetry={() => void listing.refetch()}
                    onOpenDir={(p) => setNav({ path: p })}
                    notice={listing.data?.truncated ? "항목이 많아 앞부분만 보여요. 파일 이름 검색으로 좁혀 보세요." : undefined}
                  />
                )}
                <aside className="tk-callout tk-callout--note" role="note">
                  <Icon name="info" className="tk-callout__icon" />
                  <div className="tk-callout__body"><strong className="tk-callout__title">찾을 수 있는 곳만 찾아요</strong><p>워크스페이스 밖 경로와 인증 정보(키·토큰·.env)는 목록에 나오지 않거나 민감으로 표시돼요.</p></div>
                </aside>
              </>
            )}
            </div>
          </div>
        </div>
      </ArtifactViewerHost>
    </div>
  );
}

function Breadcrumb({ ws, path, onGo }: { ws: WorkspaceOut; path: string; onGo: (p: string) => void }) {
  const segs = path === "." ? [] : path.split("/").filter(Boolean);
  // 처음 칸은 이름이 아니라 실제 위치다. 경로를 보여 주는 자리라 모노체 + '/' 로 읽힌다.
  const rootLabel = shortPath(ws.root_path);
  return (
    <nav className="tk-path files-path" aria-label="현재 위치">
      <ol>
        <li title={ws.name}>{segs.length === 0 ? <span aria-current="location">{rootLabel}</span> : <a href="#root" onClick={(e) => { e.preventDefault(); onGo("."); }}>{rootLabel}</a>}</li>
        {segs.map((s, i) => {
          const to = segs.slice(0, i + 1).join("/");
          return (
            <li key={to}>
              {i === segs.length - 1 ? <span aria-current="location">{s}</span> : <a href={`#${to}`} onClick={(e) => { e.preventDefault(); onGo(to); }}>{s}</a>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

type Q<T> = { isLoading: boolean; isError: boolean; isSuccess: boolean; error: unknown; data: T | undefined };

function FileResults<T extends FileEntry[] | { entries: FileEntry[]; truncated: boolean }>({
  query, wsId, entriesOf, showPath, empty, onRetry, onOpenDir, notice,
}: {
  query: Q<T>;
  wsId: UUID;
  entriesOf?: (d: T) => FileEntry[];
  showPath?: boolean;
  empty: React.ReactNode;
  onRetry: () => void;
  onOpenDir: (relPath: string) => void;
  notice?: string;
}) {
  if (query.isLoading) return <ListSkeleton label="파일을 찾는 중" />;
  if (query.isError) return <ErrorState error={query.error} what="파일 목록" art="md" onRetry={onRetry} />;
  if (!query.data) return null;
  const entries = entriesOf ? entriesOf(query.data) : (query.data as FileEntry[]);
  if (entries.length === 0) return <>{empty}</>;
  return (
    <>
      {notice && <p className="tk-banner tk-banner--warning" role="status"><Icon name="warning" /><span className="tk-banner__text">{notice}</span></p>}
      <ul className="tk-list" aria-label="파일 목록">
        {entries.map((e) => <li key={e.rel_path}><FileRow e={e} wsId={wsId} showPath={showPath} onOpenDir={onOpenDir} /></li>)}
      </ul>
    </>
  );
}

function FileRow({ e, wsId, showPath, onOpenDir }: { e: FileEntry; wsId: UUID; showPath?: boolean; onOpenDir: (p: string) => void }) {
  const { open } = useArtifactViewer();
  const qc = useQueryClient();
  const reg = useMutation({
    mutationFn: () => registerArtifact({ workspace_id: wsId, rel_path: e.rel_path }),
    onSuccess: (a) => {
      void qc.invalidateQueries({ queryKey: ["artifacts"] });
      open(a.id);
    },
  });
  const isDir = e.type === "dir";
  const glyph = isDir ? { type: "other", icon: "folder" as const } : glyphTypeForFilename(e.name);
  const err = reg.error ? (reg.error instanceof ApiError ? { message: REGISTER_ERRORS[reg.error.code] ?? reg.error.message, code: reg.error.code } : errorText(reg.error)) : null;
  const body = (
    <>
      <span className="tk-glyph" data-type={glyph.type}><Icon name={glyph.icon} /></span>
      <span className="tk-list__body">
        <span className="tk-list__title">{e.name}{isDir && "/"}</span>
        <span className="tk-list__meta">
          {showPath && <PathText path={e.rel_path} />}
          {!isDir && e.size !== null && <span>{formatSize(e.size)}</span>}
          {e.modified_at && <span>{formatWhen(e.modified_at)}</span>}
        </span>
        {err && <span className="tk-error" role="alert">{err.message}{err.code && <> <code>{err.code}</code></>}</span>}
      </span>
    </>
  );
  const sensitive = e.sensitive && <span className="tk-policy" data-policy="restricted"><Icon name="lock" />민감</span>;
  if (isDir) {
    return (
      <button className="tk-list__item tk-artifact tk-list__item--interactive" type="button" onClick={() => onOpenDir(e.rel_path)}>
        {body}
        {sensitive && <span className="tk-list__end">{sensitive}</span>}
      </button>
    );
  }
  return (
    <div className="tk-list__item tk-artifact" aria-disabled={e.type !== "file" || undefined}>
      {body}
      <span className="tk-list__end">
        {sensitive}
        {e.type === "file" && (
          <Button variant="ghost" size="sm" busy={reg.isPending} onClick={() => !reg.isPending && reg.mutate()}>
            {reg.isPending ? "등록 중" : "결과물로 등록"}
          </Button>
        )}
      </span>
    </div>
  );
}
