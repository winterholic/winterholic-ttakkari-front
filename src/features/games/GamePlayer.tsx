import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../../api/client";
import type { GamePlay } from "../../api/gameTypes";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { requestCapture, requestPause, pngBlobFromDataUrl } from "./captureBridge";
import type { Screenshot } from "./feedback";
import { ObjectPickLayer, ObjectPickPanel, useObjectPick } from "./ObjectPick";
import { PlayRecorderPanel, usePlayRecorder } from "./PlayRecorder";
import type { PickSelection } from "./pickBridge";
import type { ClipSelection } from "./recordBridge";
import { useGameSave } from "./useGameSave";

/** 사람이 읽는 플레이 불가 사유. 코드는 back api/games.py 의 CODE_STATUS 와 같다. */
export function playProblem(error: unknown): { title: string; detail: string; needsBuild?: boolean } {
  if (error instanceof ApiError) {
    if (error.code === "origin_unconfigured" || error.status === 503)
      return { title: "게임 미리보기 주소가 아직 설정되지 않았어요", detail: "운영 서버에 게임을 보여 줄 전용 주소(hostname)가 아직 연결되지 않았어요. 연결되면 이 자리에 게임이 열립니다." };
    if (error.code === "not_playable")
      return { title: "아직 플레이할 수 있는 빌드가 없어요", detail: "AI에게 개발을 맡기거나 빌드를 시작하면 첫 화면이 만들어져요.", needsBuild: true };
    if (error.code === "snapshot_tampered")
      return { title: "빌드 파일이 기록과 달라 열지 않았어요", detail: "안전을 위해 변조가 의심되는 빌드는 실행하지 않아요. 다른 버전으로 되돌려 보세요." };
    return { title: "게임을 열지 못했어요", detail: error.message };
  }
  return { title: "게임을 열지 못했어요", detail: error instanceof Error ? error.message : String(error) };
}

export function GamePlayer({
  play,
  loading,
  error,
  onRestart,
  onCaptured,
  onPickUse,
  onClipUse,
  onStartBuild,
  buildTitle,
  working = false,
  gameId,
}: {
  play: GamePlay | undefined;
  loading: boolean;
  error: unknown;
  /** 새 토큰을 받아 iframe 을 다시 연다. */
  onRestart: () => void;
  onCaptured: (shot: Screenshot) => void;
  /** 선택한 오브젝트를 수정 요청에 담는다. 없으면 선택 결과는 보기만 한다 */
  onPickUse?: (selection: PickSelection) => void;
  onClipUse?: (selection: ClipSelection) => void;
  onStartBuild?: () => void;
  buildTitle: string;
  /** AI 가 이 게임을 만들거나 고치는 중이면 빌드 시작 버튼 대신 기다리라는 안내를 보인다(끝나면 서버가 자동 빌드한다). */
  working?: boolean;
  /** 게임별 세이브 슬롯의 키. 없으면 세이브를 보관하지 않는다. */
  gameId?: string;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  // 어느 play URL 에서 멈췄는지로 기록해, 다른 빌드를 열면 자연스럽게 '재생 중'으로 돌아간다.
  const [pausedUrl, setPausedUrl] = useState<string | null>(null);
  const paused = pausedUrl !== null && pausedUrl === play?.url;
  const [pausing, setPausing] = useState(false);
  const [pauseError, setPauseError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const save = useGameSave(gameId ?? "", frameRef, play, !!gameId && !!play);
  // 오브젝트 선택 모드(back ADR 0059). 켜면 게임 화면 위에 선택 레이어가 덮여 탭이 게임 입력이 아니라 선택 질의가 된다.
  const [picking, setPicking] = useState(false);
  const [pickSelected, setPickSelected] = useState(0);
  const objectPick = useObjectPick(frameRef, play);
  const pickPanelRef = useRef<HTMLDivElement>(null);
  // 플레이 녹화: 담기는 메모리에만, 최종 AI 수정 요청 때 업로드한다.
  const [recordOpen, setRecordOpen] = useState(false);
  const recorder = usePlayRecorder(frameRef, play);
  const pickStatus = objectPick.state.status;
  // 모바일에서는 결과 목록이 접힌 화면 아래에 있어서, 결과가 나오면 보이는 만큼만 스크롤한다(게임 화면을 멀리 밀지 않는다).
  useEffect(() => {
    if (pickStatus === "done" || pickStatus === "error") pickPanelRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [pickStatus]);
  const stopPicking = useCallback(() => {
    setPicking(false);
    setPickSelected(0);
    objectPick.reset();
  }, [objectPick]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const capture = useCallback(async () => {
    const frame = frameRef.current;
    if (!frame || !play) return;
    setCapturing(true);
    setCaptureError(null);
    try {
      const r = await requestCapture(frame, play.origin);
      const blob = pngBlobFromDataUrl(r.dataUrl);
      onCaptured({
        blob, url: URL.createObjectURL(blob), width: r.width, height: r.height, source: "bridge-postmessage",
        capturedAt: new Date().toISOString(), buildId: play.build_id, buildSeq: play.build_seq, bundleSha256: play.bundle_sha256,
      });
    } catch (e) {
      setCaptureError(e instanceof Error ? e.message : String(e));
    } finally {
      setCapturing(false);
    }
  }, [play, onCaptured]);

  const togglePause = useCallback(async () => {
    const frame = frameRef.current;
    if (!frame || !play) return;
    setPausing(true);
    setPauseError(null);
    try {
      const r = await requestPause(frame, play.origin, !paused);
      if (!r.supported) setPauseError("이 게임은 일시정지를 지원하지 않아요.");
      else setPausedUrl(r.paused ? play.url : null);
    } catch (e) {
      setPauseError(e instanceof Error ? e.message : String(e));
    } finally {
      setPausing(false);
    }
  }, [play, paused]);

  const toggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (fullscreen) {
      if (document.fullscreenElement) void document.exitFullscreen();
      setFullscreen(false);
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => setFullscreen(true));
    } else {
      // iOS Safari 는 일반 요소의 전체화면 API 가 없어 화면을 덮는 방식으로 대신한다.
      setFullscreen(true);
    }
  };

  // 다른 출처 iframe 은 연결 실패해도 load 만 불리고 내용을 볼 수 없다. 본문을 받지 않는 HEAD 로 연결만 확인해 브라우저 기본 오류 화면 대신 앱 오류 상태를 보인다.
  const frameId = play ? `${play.url}#${frameKey}` : null;
  const [unreachable, setUnreachable] = useState<string | null>(null);
  useEffect(() => {
    if (!play || !frameId || typeof fetch !== "function") return;
    const ctl = new AbortController();
    void (async () => {
      try {
        await fetch(play.url, { method: "HEAD", mode: "no-cors", cache: "no-store", signal: ctl.signal });
      } catch {
        if (!ctl.signal.aborted) setUnreachable(frameId);
      }
    })();
    return () => ctl.abort();
  }, [play, frameId]);

  const rawProblem = error ? playProblem(error) : unreachable !== null && unreachable === frameId
    ? { title: "게임 화면에 연결하지 못했어요", detail: "네트워크나 게임 전용 주소를 확인한 뒤 다시 열어 보세요.", retry: true as const }
    : null;
  // 플레이할 빌드가 아직 없는 이유가 AI 작업 중이면 오류가 아니라 진행 안내다
  const problem = rawProblem && "needsBuild" in rawProblem && rawProblem.needsBuild && working
    ? { title: "AI가 게임을 만드는 중이에요", detail: "끝나면 자동으로 빌드되어 이 자리에 게임이 열려요. 이 화면을 닫아도 작업은 계속돼요.", needsBuild: false, busy: true }
    : rawProblem;

  return (
    <section className="game-player" aria-label="게임 화면">
      <div className="game-stage" ref={stageRef} data-fullscreen={fullscreen ? "" : undefined}>
        {play && !problem ? (
          <iframe
            key={`${play.url}#${frameKey}`}
            ref={frameRef}
            className="game-stage__frame"
            title={`게임 화면 ${buildTitle}`}
            src={play.url}
            sandbox={play.sandbox}
            allow="fullscreen; autoplay; gamepad"
            referrerPolicy="no-referrer"
            loading="eager"
          />
        ) : (
          <div className="game-stage__empty" role={problem && !("busy" in problem) ? "alert" : "status"}>
            {loading && !problem && (
              <>
                <span className="tk-spinner" aria-hidden="true" />
                <p>게임을 여는 중</p>
              </>
            )}
            {problem && (
              <>
                {"busy" in problem ? <span className="tk-spinner" aria-hidden="true" /> : <Icon name={"needsBuild" in problem && problem.needsBuild ? "info" : "warning"} />}
                <p className="game-stage__empty-title">{problem.title}</p>
                <p className="game-stage__empty-detail">{problem.detail}</p>
                {"retry" in problem && <Button size="sm" variant="primary" onClick={() => { onRestart(); setFrameKey((k) => k + 1); setUnreachable(null); }}>다시 열기</Button>}
                {"needsBuild" in problem && problem.needsBuild && onStartBuild && <Button size="sm" variant="primary" onClick={onStartBuild}>빌드 시작</Button>}
              </>
            )}
          </div>
        )}
        {picking && play && !problem && (
          <ObjectPickLayer
            onPick={(fx, fy) => { setPickSelected(0); void objectPick.pickAt(fx, fy); }}
            hit={objectPick.state.outcome?.supported ? (objectPick.state.outcome.hits[pickSelected] ?? null) : null}
            at={objectPick.state.at}
          />
        )}
        {fullscreen && (
          <button className="tk-icon-button game-stage__exit" type="button" aria-label="전체화면 닫기" onClick={toggleFullscreen}>
            <Icon name="x" />
          </button>
        )}
      </div>
      <div className="tk-toolbar game-toolbar" role="toolbar" aria-label="게임 조작">
        <div className="tk-toolbar__group">
          <Button size="sm" variant="ghost" title="처음부터 다시 재생" onClick={() => { onRestart(); setFrameKey((k) => k + 1); setPausedUrl(null); setPauseError(null); stopPicking(); }} disabled={loading} aria-label="처음부터 다시 재생">
            <Icon name="retry" />
            <span>재생</span>
          </Button>
          {/* 일시정지는 bridge 의 ttakkari:pause/resume 메시지로 게임이 직접 멈춘다(ADR 0052). 이전 템플릿 빌드는 응답이 없어 안내만 보인다. */}
          <Button size="sm" variant="ghost" title={paused ? "계속하기" : "일시정지"} onClick={() => void togglePause()} busy={pausing} disabled={!play || !!problem} aria-pressed={paused} aria-label={paused ? "계속하기" : "일시정지"}>
            <Icon name={paused ? "play" : "hand"} />
            <span>{paused ? "계속" : "일시정지"}</span>
          </Button>
        </div>
        <span className="tk-toolbar__spacer" />
        <div className="tk-toolbar__group">
          <Button size="sm" variant="primary" onClick={() => void capture()} busy={capturing} disabled={!play || !!problem} aria-label="현재 화면 캡처">
            <Icon name="camera" />
            <span>캡처</span>
          </Button>
          <Button size="sm" variant="ghost" title="오브젝트 선택" onClick={() => (picking ? stopPicking() : setPicking(true))} disabled={!play || !!problem} aria-pressed={picking} aria-label={picking ? "오브젝트 선택 끝내기" : "오브젝트 선택"}>
            <Icon name="search" />
            <span>{picking ? "선택 끝" : "오브젝트"}</span>
          </Button>
          <Button size="sm" variant="ghost" title="플레이 녹화" onClick={() => { if (recordOpen) recorder.reset(); setRecordOpen(!recordOpen); }} disabled={!play || !!problem} aria-pressed={recordOpen} aria-label={recordOpen ? "녹화 닫기" : "플레이 녹화"}>
            <Icon name="film" />
            <span>{recordOpen ? "녹화 닫기" : "녹화"}</span>
          </Button>
          <Button size="sm" variant="ghost" title="전체화면" onClick={toggleFullscreen} disabled={!play || !!problem} aria-label={fullscreen ? "전체화면 닫기" : "전체화면"}>
            <Icon name="expand" />
            <span>전체화면</span>
          </Button>
        </div>
      </div>
      {picking && (
        <div ref={pickPanelRef}>
          <ObjectPickPanel
            state={objectPick.state}
            selected={pickSelected}
            onSelect={setPickSelected}
            onUse={onPickUse && play && objectPick.state.at
              ? (hit) => onPickUse({ hit, point: objectPick.state.at as [number, number], buildId: play.build_id, buildSeq: play.build_seq })
              : undefined}
          />
        </div>
      )}
      {recordOpen && play && !problem && <PlayRecorderPanel recorder={recorder} onUse={onClipUse ? (segment) => onClipUse({ ...segment, buildId: play.build_id, buildSeq: play.build_seq }) : undefined} />}
      {gameId && save.saved && (
        <p className="game-save" role="status">
          <Icon name="check" />
          <span>진행이 이 기기에 저장돼 있어요{save.saved.savedAt ? " · " + new Date(save.saved.savedAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : ""}</span>
          {confirmClear ? (
            <>
              <Button size="xs" variant="danger" onClick={() => { setConfirmClear(false); void save.clear(); }}>지우기</Button>
              <Button size="xs" onClick={() => setConfirmClear(false)}>취소</Button>
            </>
          ) : (
            <Button size="xs" onClick={() => setConfirmClear(true)} aria-label="저장된 진행 지우기">저장 지우기</Button>
          )}
        </p>
      )}
      {captureError && <p className="tk-error" role="alert">{captureError}</p>}
      {pauseError && <p className="tk-error" role="alert">{pauseError}</p>}
    </section>
  );
}
