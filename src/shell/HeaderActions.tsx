import { Link, useNavigate } from "react-router";
import { Menu } from "../ui/Menu";
import { Icon, type IconName } from "../ui/Icon";
import { useMediaQuery } from "./useMediaQuery";

/** 헤더 actions 가 제목 폭을 누르기 시작하는 지점. 이 아래에서는 보조 링크를 메뉴로, 주 행동을 아이콘으로 줄인다. */
export const NARROW_HEADER = "(max-width: 47.99rem)";

/**
 * 헤더의 보조 링크 모음. 넓으면 ghost 버튼 줄, 좁으면 '더보기' 메뉴 하나(트리거 이름은 label).
 * 링크가 둘 이상 줄지어 제목을 짓누르는 문제(docs 디자인 점검 U11)를 한 곳에서 푼다.
 */
export function HeaderLinks({ label, items }: { label: string; items: { label: string; to: string }[] }) {
  const narrow = useMediaQuery(NARROW_HEADER);
  const navigate = useNavigate();
  if (narrow) {
    return (
      <Menu label={label} items={items.map((i) => ({ label: i.label, onSelect: () => navigate(i.to) }))}>
        <Icon name="more" />
      </Menu>
    );
  }
  return (
    <nav className="hdr-links" aria-label={label}>
      {items.map((i) => <Link key={i.to} className="tk-button tk-button--ghost tk-button--sm" to={i.to}>{i.label}</Link>)}
    </nav>
  );
}

/** 헤더의 주 행동 링크. 좁으면 아이콘만 남기고 이름은 aria-label 이 맡는다. */
export function HeaderAction({ to, label, icon }: { to: string; label: string; icon: IconName }) {
  return (
    <Link className="tk-button tk-button--sm tk-button--primary hdr-action" to={to} aria-label={label}>
      <Icon name={icon} /><span className="hdr-action__label">{label}</span>
    </Link>
  );
}
