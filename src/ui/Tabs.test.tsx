import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { TabList } from "./Tabs";

afterEach(cleanup);

const items = [
  { id: "a", label: "가" },
  { id: "b", label: "나", count: 3, countLabel: "안 읽음 3개" },
  { id: "c", label: "다" },
];

function Harness({ onChange }: { onChange?: (id: string) => void }) {
  const [value, setValue] = useState("a");
  return <>
    <TabList label="구분" items={items} value={value} idPrefix="t" panelId="panel" onChange={id => { setValue(id); onChange?.(id); }} />
    <div role="tabpanel" id="panel" aria-labelledby={`t-${value}`} />
  </>;
}

describe("TabList", () => {
  it("tablist/tab/aria 를 노출하고 선택된 탭만 tabIndex 0 이다", () => {
    render(<Harness />);
    expect(screen.getByRole("tablist").getAttribute("aria-label")).toBe("구분");
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map(t => t.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
    expect(tabs.map(t => t.tabIndex)).toEqual([0, -1, -1]);
    expect(tabs[0].id).toBe("t-a");
    expect(tabs.every(t => t.getAttribute("aria-controls") === "panel")).toBe(true);
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe("t-a");
    expect(screen.getByLabelText("안 읽음 3개").textContent).toBe("3");
  });

  it("클릭하면 onChange 를 부른다", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole("tab", { name: /^나/ }));
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("→ ← 는 포커스를 옮기며 선택하고 양 끝에서 돈다", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const tabs = () => screen.getAllByRole("tab");
    tabs()[0].focus();
    fireEvent.keyDown(tabs()[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(tabs()[1]);
    expect(onChange).toHaveBeenLastCalledWith("b");
    expect(tabs()[1].getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(tabs()[1], { key: "ArrowLeft" });
    fireEvent.keyDown(tabs()[0], { key: "ArrowLeft" });
    expect(document.activeElement).toBe(tabs()[2]);
    expect(onChange).toHaveBeenLastCalledWith("c");
    fireEvent.keyDown(tabs()[2], { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("a");
  });

  it("Home/End 는 처음과 끝으로 가고 다른 키는 무시한다", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const tabs = () => screen.getAllByRole("tab");
    fireEvent.keyDown(tabs()[0], { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith("c");
    fireEvent.keyDown(tabs()[2], { key: "Home" });
    expect(onChange).toHaveBeenLastCalledWith("a");
    onChange.mockClear();
    fireEvent.keyDown(tabs()[0], { key: "a" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("배지 숫자만 바뀐 리렌더는 사용자가 민 scrollLeft 를 되돌리지 않는다", () => {
    const { rerender } = render(<TabList label="구분" items={items} value="a" idPrefix="t" panelId="p" onChange={() => {}} />);
    const box = screen.getByRole("tablist");
    box.scrollLeft = 40;
    rerender(<TabList label="구분" items={items.map(i => (i.id === "b" ? { ...i, count: 9 } : i))} value="a" idPrefix="t" panelId="p" onChange={() => {}} />);
    expect(box.scrollLeft).toBe(40);
  });
});
