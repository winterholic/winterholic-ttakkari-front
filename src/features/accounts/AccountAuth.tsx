import { useEffect, useReducer, type ReactNode } from "react";
import { beginAccountLogin, cancelAccountLogin, checkAccountLogin } from "../../api/client";
import type { AccountOut } from "../../api/types";
import { Icon } from "../../ui/Icon";
import { toast } from "../../ui/toastStore";
import { errorText } from "../viewer/api";
import { authTimes, authView, countdown, parseTime, relTime, type AuthView } from "./authState";
import { initReauth, reauthReducer } from "./reauthFlow";
import { useNow } from "./useNow";
import "./accountAuth.css";

/** 로그인 명령을 클립보드에 복사한다. 실패하면 직접 복사하도록 안내한다. */
export function copyLoginCommand(command: string): void {
  void navigator.clipboard?.writeText(command).then(
    () => toast({ message: "명령을 복사했어요. Mac Studio 터미널에 붙여 넣으세요." }),
    () => toast({ message: "복사하지 못했어요. 길게 눌러 직접 복사해 주세요.", tone: "danger" }),
  );
}

/** 계정 행: 상태가 ready 가 아닐 때 auth.message 한 줄을, 항상 시각 요약을 보인다(전체는 로그인·재인증 모달의 상세). */
export function AuthSummaryLines({ view, now }: { view: AuthView; now: number }) {
  const times = view.auth ? authTimes(view.auth, now) : [];
  const hold = view.maintenance ? `배정 제외 · ${relTime(view.auth?.maintenance_until, now) ?? "곧"} 해제` : view.blocked ? "새 작업 배정 제외" : null;
  return <>
    {(!view.ok || view.maintenance) && <span className="tk-list__meta account-auth__message" title={view.message}>{view.message}</span>}
    {(hold || times.length > 0) && <span className="tk-list__meta account-auth__times">
      {hold && <span className="tk-badge tk-badge--warning">{hold}</span>}
      {times.map((t) => <span key={t}>{t}</span>)}
    </span>}
  </>;
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return <div className="account-auth__item"><dt>{k}</dt><dd>{children}</dd></div>;
}

function When({ iso, now }: { iso: string | null; now: number }) {
  const rel = relTime(iso, now);
  const t = parseTime(iso);
  if (rel == null || t == null) return <>없음</>;
  return <time dateTime={new Date(t).toISOString()} title={new Date(t).toLocaleString("ko-KR")}>{rel}</time>;
}

/** 모달의 인증 상세. 행에는 없는 CLI 버전·계정·사유 코드까지 보인다. */
export function AuthDetails({ view, now }: { view: AuthView; now: number }) {
  const auth = view.auth;
  if (!auth) return null;
  return (
    <details className="account-auth__details">
      <summary>인증 상세</summary>
      <dl className="account-auth__list">
        <Row k="상태">{view.label}{auth.reason ? <> <code className="tk-mono">{auth.reason}</code></> : null}</Row>
        <Row k="마지막 확인"><When iso={auth.checked_at} now={now} /></Row>
        <Row k="이 상태가 된 때"><When iso={auth.since} now={now} /></Row>
        <Row k="마지막 정상 확인"><When iso={auth.last_ready_at} now={now} /></Row>
        <Row k="다음 자동 점검"><When iso={auth.next_check_at} now={now} /></Row>
        <Row k="CLI 버전">{auth.cli_version ?? "알 수 없음"}</Row>
        <Row k="로그인 계정">{auth.principal ?? "알 수 없음"}</Row>
      </dl>
    </details>
  );
}

/** 사용량 카드: ready 가 아니거나 로그인 진행 중일 때만 한 줄로 알린다. */
export function AuthNote({ view, now }: { view: AuthView | null; now: number }) {
  if (!view || view.ok) return null;
  const checked = relTime(view.auth?.checked_at, now);
  return (
    <p className="usage__note account-auth__note" data-state={view.state} data-tone={view.tone}>
      <span className="account-auth__note-label">{view.label}</span>
      <span>{view.message}</span>
      {checked && <span>확인 {checked}</span>}
    </p>
  );
}

/**
 * 다시 로그인 절차. 시작하면 서버가 이 계정만 잠시 새 작업 배정에서 빼고 공식 로그인 명령을 준다.
 * 로그인은 사용자가 터미널에서 직접 하고, 끝나면 확인을 눌러 서버가 공식 CLI 로 점검한다.
 */
export function ReauthPanel({ account, onAccount }: { account: AccountOut; onAccount: (a: AccountOut) => void }) {
  const [s, dispatch] = useReducer(reauthReducer, undefined, () => initReauth(account, Date.now()));
  // 진행 중에는 초 단위 카운트다운, 아니면 상대 시간만 맞춘다.
  const now = useNow(s.phase === "waiting" ? 1000 : 30_000);
  const view = authView(account, now);
  const principal = view?.auth?.principal ?? account.login_label;

  useEffect(() => {
    if (s.phase === "waiting" && countdown(s.until, now) == null) dispatch({ type: "expire" });
  }, [s, now]);

  const start = async () => {
    dispatch({ type: "start" });
    try {
      const out = await beginAccountLogin(account.id);
      dispatch({ type: "started", out });
      onAccount({ ...account, auth: out.auth, login_command: out.login_command });
    } catch (e) {
      dispatch({ type: "startFailed", message: errorText(e).message });
    }
  };
  const check = async () => {
    dispatch({ type: "check" });
    try {
      const next = await checkAccountLogin(account.id);
      dispatch({ type: "checked", account: next });
      onAccount(next);
      if (next.auth?.state === "ready") toast({ message: `${next.name} 로그인을 확인했어요.` });
    } catch (e) {
      dispatch({ type: "checkFailed", message: errorText(e).message });
    }
  };
  const cancel = async () => {
    dispatch({ type: "cancel" });
    try {
      onAccount(await cancelAccountLogin(account.id));
      dispatch({ type: "cancelled" });
    } catch (e) {
      dispatch({ type: "cancelFailed", message: errorText(e).message });
    }
  };

  if (s.phase === "waiting") {
    const left = countdown(s.until, now);
    return (
      <div className="account-login account-reauth">
        <ol className="account-reauth__steps">
          <li>Mac Studio의 <strong>일반 터미널(Terminal.app)</strong>에 아래 명령을 붙여넣어 실행해요.</li>
          <li>열린 브라우저에서 {principal ? <strong>{principal}</strong> : "이 계정에 쓰는"} 계정으로 승인해요.</li>
          <li>끝나면 아래 「로그인 완료 확인」을 눌러요.</li>
        </ol>
        <span className="account-login__row">
          <code className="account-form__cmd tk-mono">{s.command}</code>
          <button className="tk-button tk-button--xs" type="button" onClick={() => copyLoginCommand(s.command)}>
            <Icon name="copy" />
            복사
          </button>
        </span>
        <p className="account-row__warn account-reauth__hold" role="status">
          이 계정은 새 작업 배정에서 빠져 있어요{left ? <> · {left} 뒤 자동으로 돌아와요</> : null}. 이미 실행 중인 작업은 계속돼요.
        </p>
        {s.lastCheck && <p className="account-row__warn" role="status">아직 준비되지 않았어요 · {s.lastCheck.message}</p>}
        {s.error && <p className="tk-error" role="alert">{s.error}</p>}
        <span className="account-login__row">
          <button className="tk-button tk-button--primary" type="button" disabled={!!s.busy} aria-busy={s.busy === "check" || undefined} onClick={() => void check()}>
            <Icon name="retry" />
            {s.busy === "check" ? "확인 중…" : "로그인 완료 확인"}
          </button>
          <button className="tk-button" type="button" disabled={!!s.busy} aria-busy={s.busy === "cancel" || undefined} onClick={() => void cancel()}>
            취소
          </button>
        </span>
      </div>
    );
  }

  const blocked = view?.blocked ?? false;
  return (
    <div className="account-login account-reauth">
      {s.phase === "done" && <>
        <p className="account-state account-state--ok" role="status">로그인을 확인했어요{s.auth?.principal ? ` · ${s.auth.principal}` : ""}</p>
        <p>이 계정은 다시 새 작업 배정 대상이에요.{s.verifying ? " 사용량 확인은 곧 이어서 해요." : ""}</p>
      </>}
      {s.phase === "ended" && <p role="status">
        {s.reason === "cancelled" ? "로그인 진행 표시를 풀었어요." : "로그인 진행 시간이 끝났어요."}{" "}
        {blocked ? "로그인이 필요한 상태라 새 작업 배정에서는 계속 빠져 있어요." : "이 계정은 다시 새 작업 배정 대상이에요."}
      </p>}
      {s.phase === "idle" && <p>
        {view?.ok ? "로그인돼 있어도 다시 인증할 수 있어요. " : ""}
        「다시 로그인」을 누르면 이 계정만 약 15분간 새 작업 배정에서 빠지고 로그인 명령을 보여 줘요. 실행 중인 작업과 다른 계정은 그대로예요. 따까리가 로그인을 대신 실행하지는 않아요.
      </p>}
      {s.phase === "idle" && s.error && <p className="tk-error" role="alert">{s.error}</p>}
      <span className="account-login__row">
        <button className={`tk-button${s.phase === "done" ? "" : " tk-button--primary"}`} type="button" disabled={s.phase === "starting"} aria-busy={s.phase === "starting" || undefined} onClick={() => void start()}>
          <Icon name="retry" />
          {s.phase === "starting" ? "시작하는 중…" : "다시 로그인"}
        </button>
      </span>
    </div>
  );
}
