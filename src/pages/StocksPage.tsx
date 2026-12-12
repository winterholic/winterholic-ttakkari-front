import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { listStocksProviders } from "../api/client";
import { useForegroundResync } from "../hooks/useForegroundResync";
import { PageHeader } from "../shell/PageHeader";
import { Icon } from "../ui/Icon";
import "./stocks.css";

/**
 * 주식 투자 상위 화면. 아직은 자리표시만 두고, 실제 연결은 하위 페이지가 맡는다.
 * 새 증권사가 늘면 여기에 행이 늘어난다.
 */
export function StocksPage() {
  const providers = useQuery({ queryKey: ["stocks", "overview"], queryFn: listStocksProviders });
  useForegroundResync(() => { void providers.refetch(); });
  return <div className="tk-screen stocks-page">
    <PageHeader title="주식 투자" />
    <div className="tk-screen__body"><div className="tk-container tk-container--md">
      <p className="stocks-lead">증권사 연결 상태를 확인하는 읽기 전용 화면이에요. 주문과 이체는 하지 않아요.</p>

      {providers.isPending && <p className="tk-status" role="status" aria-busy="true"><span className="tk-spinner tk-spinner--sm" aria-hidden="true" />연결 목록을 불러오는 중</p>}
      {providers.isError && <p className="tk-status tk-status--warning" role="alert">연결 목록을 불러오지 못했어요.</p>}
      {providers.data && providers.data.length === 0 && <p className="stocks-muted">연결된 증권사가 없어요.</p>}
      {providers.data && providers.data.length > 0 && <section className="stocks-panel" aria-labelledby="stocks-conn-title">
        <div className="stocks-panel__head">
          <h2 id="stocks-conn-title" className="stocks-panel__title">증권사 연결</h2>
          <span className="stocks-muted">{`연결됨 ${providers.data.filter(p => p.state === "ready").length} / ${providers.data.length}`}</span>
        </div>
        <nav className="stocks-grid" aria-label="증권사 연결">
          {providers.data.map(p => <Link key={p.id} to={p.detail} className="stocks-card">
            <span className="stocks-card__text">
              <strong>{p.name} 연결</strong>
              <small className="stocks-state-text" data-tone={providerTone(p.state)}>{providerHint(p.state)}</small>
            </span>
            <span className="stocks-card__meta">{p.checked_at ? `마지막 확인 ${checkedLabel(p.checked_at)}` : "확인 기록 없음"}</span>
            <span className="stocks-card__go">{providerAction(p.state)}<Icon name="chevron-right" /></span>
          </Link>)}
        </nav>
      </section>}

    </div></div>
  </div>;
}

const checkedLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "시각 미상" : new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" }).format(date);
};

function providerHint(state: string): string {
  switch (state) {
    case "running": return "확인 중";
    case "ready": return "연결됨";
    case "login_required": return "로그인 필요";
    case "never_checked": return "아직 확인하지 않았어요";
    case "error": case "failed": return "오류";
    case "disabled": return "꺼짐";
    default: return "상태를 확인해 주세요";
  }
}

function providerAction(state: string): string {
  if (state === "login_required") return "로그인하기";
  if (state === "ready") return "열기";
  return "상태 보기";
}

/** 정상은 조용히, 행동이 필요하거나 오류인 상태만 색을 준다. 글자는 항상 함께 둔다. */
function providerTone(state: string): string {
  if (state === "error" || state === "failed") return "danger";
  if (state === "login_required" || state === "never_checked") return "warning";
  return "";
}
