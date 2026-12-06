import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router";
import { FeatureDirectory } from "./FeatureDirectory";
import { FEATURES, groupFeatures, moreFeatures } from "./features";

afterEach(() => { cleanup(); localStorage.removeItem("ttakkari:feature-favorites:v1"); });

describe("feature directory", () => {
  it("모든 기능을 중복 없이 분류하고 신규 미분류 기능도 노출한다", () => {
    expect(groupFeatures(FEATURES).flatMap((g) => g.items.map((f) => f.root)).sort()).toEqual(FEATURES.map((f) => f.root).sort());
    const extra = { ...FEATURES[0], root: "new-feature" };
    expect(groupFeatures([extra])).toEqual([{ label: "기타", items: [extra] }]);
  });
  it("모바일 기능 검색 및 즐겨찾기 이동과 저장", () => {
    const mount = () => render(<MemoryRouter><FeatureDirectory features={moreFeatures()} label="기능" /></MemoryRouter>);
    const first = mount();
    fireEvent.change(screen.getByRole("searchbox", { name: "기능 검색" }), { target: { value: "GitHub" } });
    expect(screen.getByRole("link", { name: "GitHub" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "날씨 브리핑" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "GitHub 즐겨찾기" }));
    expect(within(screen.getByRole("region", { name: "즐겨찾기" })).getByRole("link", { name: "GitHub" })).toBeTruthy();
    first.unmount();
    mount();
    expect(within(screen.getByRole("region", { name: "즐겨찾기" })).getByRole("link", { name: "GitHub" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "GitHub" })).toHaveLength(1);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "no-such-feature-zzz" } });
    expect(screen.getByRole("status").textContent).toContain("검색 결과가 없어요");
  });
});
