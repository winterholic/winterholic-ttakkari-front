import { useState } from "react";
import { Link } from "react-router";
import { Icon } from "../ui/Icon";
import { groupFeatures, type Feature } from "./features";
import "../pages/more.css";

const FAVORITES_KEY = "ttakkari:feature-favorites:v1";
function readFavorites(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((root): root is string => typeof root === "string") : [];
  } catch { return []; }
}

export function FeatureDirectory({ features, label, currentRoot, onNavigate }: {
  features: readonly Feature[];
  label: string;
  currentRoot?: string;
  onNavigate?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [favorites, setFavorites] = useState(readFavorites);
  const groups = groupFeatures(features, query);
  const pinned = groups.flatMap((group) => group.items).filter((f) => favorites.includes(f.root));
  const sections = [
    ...(pinned.length ? [{ label: "즐겨찾기", items: pinned }] : []),
    ...groups.map((group) => ({ ...group, items: group.items.filter((f) => !favorites.includes(f.root)) })).filter((group) => group.items.length),
  ];
  const toggleFavorite = (root: string) => {
    const next = favorites.includes(root) ? favorites.filter((id) => id !== root) : [...favorites, root];
    setFavorites(next);
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(next)); } catch { /* 저장소를 못 써도 현재 화면에서는 동작한다. */ }
  };
  return (
    <div className="feature-directory">
      <div className="feature-directory__search">
        <Icon name="search" />
        <input className="tk-input" type="search" aria-label="기능 검색" placeholder="기능 이름 또는 설명 검색" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <nav className="feature-directory__groups" aria-label={label}>
        {sections.map((group) => (
          <section className="feature-directory__section" key={group.label} aria-label={group.label}>
            <h2>{group.label}</h2>
            <ul className="feature-directory__list">
              {group.items.map((f) => (
                <li className="feature-directory__row" key={f.root}>
                  <Link className="feature-directory__link" to={f.to} aria-label={f.label} aria-current={currentRoot === f.root ? "page" : undefined} onClick={onNavigate}>
                    <Icon name={f.icon} />
                    <span className="feature-directory__text"><span>{f.label}</span><small>{f.description}</small></span>
                    <Icon name="chevron-right" />
                  </Link>
                  <button className="tk-icon-button feature-directory__favorite" type="button" aria-label={`${f.label} 즐겨찾기`} aria-pressed={favorites.includes(f.root)} onClick={() => toggleFavorite(f.root)}>
                    <Icon name="star" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!sections.length && <p className="tk-body-sm tk-text-tertiary" role="status">검색 결과가 없어요. 다른 검색어를 입력해 보세요.</p>}
      </nav>
    </div>
  );
}
