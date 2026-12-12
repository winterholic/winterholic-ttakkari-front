import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listGames, registerGame } from "../api/client";
import type { Game } from "../api/gameTypes";
import { engineLabel } from "../features/games/GameCockpit";
import { GameCreate } from "../features/games/GameCreate";
import { errorText } from "../features/viewer/api";
import { PageHeader } from "../shell/PageHeader";
import { Art } from "../ui/Art";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/toastStore";
import "../features/games/games.css";

/** 상태는 예외만 배지로 낸다. 플레이 가능한 게임은 버전만 보인다. */
function buildState(g: Game): { version: string; badge: { text: string; tone: "info" | "danger" } | null } {
  const b = g.last_build;
  if (!b) return { version: "빌드 없음", badge: null };
  if (b.status === "building") return { version: `v${b.seq}`, badge: { text: "빌드 중", tone: "info" } };
  if (b.status === "succeeded") return { version: `v${b.seq}`, badge: null };
  return { version: `v${b.seq}`, badge: { text: "빌드 실패", tone: "danger" } };
}

/** /games — 게임 스튜디오 목록. 게임 소스는 서버의 games 폴더에 있는 저장소를 slug 로 연결한다. */
export function GamesPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["games"], queryFn: listGames });
  const [slug, setSlug] = useState("");
  const add = useMutation({
    mutationFn: () => registerGame(slug.trim()),
    onSuccess: (g) => { setSlug(""); void qc.invalidateQueries({ queryKey: ["games"] }); toast({ message: `${g.name} 게임을 연결했어요`, tone: "success" }); },
  });
  return (
    <div className="tk-screen">
      <PageHeader title="게임 스튜디오" />
      <div className="tk-screen__body">
        <div className="tk-container tk-container--md games-list">
          <GameCreate onCreated={(out) => navigate("/games/" + out.game.id)} />
          {q.isPending && <p className="tk-status tk-status--agent" role="status"><span className="tk-spinner tk-spinner--sm" aria-hidden="true" />게임을 불러오는 중</p>}
          {q.isError && <p className="tk-error" role="alert">{errorText(q.error).message}</p>}
          {q.data?.length === 0 && (
            <div className="tk-empty tk-empty--page">
              <Art name="state-empty" />
              <p className="tk-empty__title">만든 게임이 아직 없어요</p>
              <p className="tk-body-sm tk-text-tertiary">위 입력칸에 아이디어를 한 줄 적으면 AI가 만들어 이 목록에 올려 줘요.</p>
            </div>
          )}
          {(q.data?.length ?? 0) > 0 && (
            <>
            <h2 className="games-list__head">내 게임 <span>{q.data?.length}</span></h2>
            <ul className="games-list__items" aria-label="게임 목록">
              {q.data?.map((g) => {
                const st = buildState(g);
                return (
                  <li key={g.id}>
                    <Link className="games-card" to={`/games/${g.id}`}>
                      <span className="games-card__text">
                        <span className="games-card__name">{g.name}</span>
                        <span className="games-card__meta">{engineLabel(g.engine_id)}</span>
                      </span>
                      <span className="games-card__ver">{st.version}</span>
                      {st.badge && <Badge tone={st.badge.tone}>{st.badge.text}</Badge>}
                      <Icon name="chevron-right" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            </>
          )}
          <details className="games-list__add">
            <summary>이미 있는 저장소 연결하기</summary>
            <form onSubmit={(e) => { e.preventDefault(); if (slug.trim()) add.mutate(); }}>
              <label className="tk-label" htmlFor="game-slug">저장소 이름(slug)</label>
              <input id="game-slug" className="tk-input" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="예: flappy-dot" autoCapitalize="none" autoCorrect="off" />
              {add.isError && <p className="tk-error" role="alert">{errorText(add.error).message}</p>}
              <Button type="submit" variant="primary" busy={add.isPending} disabled={!slug.trim()}>연결</Button>
            </form>
          </details>
        </div>
      </div>
    </div>
  );
}
