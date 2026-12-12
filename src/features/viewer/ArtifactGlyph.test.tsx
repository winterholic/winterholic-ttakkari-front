import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ contentBlob: vi.fn(async () => new Blob(["x"])) }));
vi.mock("../../api/client", () => ({ contentBlob: (...a: unknown[]) => h.contentBlob(...(a as [])) }));

import { ArtifactGlyph } from "./ArtifactGlyph";

const mount = (a: Parameters<typeof ArtifactGlyph>[0]["a"]) =>
  render(<QueryClientProvider client={new QueryClient()}><ArtifactGlyph a={a} /></QueryClientProvider>);

afterEach(() => { cleanup(); vi.unstubAllGlobals(); h.contentBlob.mockClear(); });

describe("ArtifactGlyph", () => {
  it("화면에 들어오기 전에는 이미지도 원본을 받지 않고 종류 아이콘만 둔다", () => {
    const { container } = mount({ id: "i1", kind: "image", export_policy: "allow", size_bytes: 1000 });
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
    expect(h.contentBlob).not.toHaveBeenCalled();
  });

  it("화면에 들어온 작은 이미지만 받아 썸네일로 쓴다", async () => {
    let fire: (v: boolean) => void = () => {};
    vi.stubGlobal("IntersectionObserver", class { constructor(cb: (e: { isIntersecting: boolean }[]) => void) { fire = (v) => cb([{ isIntersecting: v }]); } observe() {} disconnect() {} });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:t", revokeObjectURL: () => {} }));
    const { container } = mount({ id: "i2", kind: "image", export_policy: "allow", size_bytes: 1000 });
    act(() => fire(true));
    await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
    expect(h.contentBlob).toHaveBeenCalledTimes(1);
  });

  it("민감하거나 큰 이미지와 영상은 화면에 들어와도 받지 않는다", async () => {
    // 실제 관찰자처럼 observe 뒤에 비동기로 알린다.
    vi.stubGlobal("IntersectionObserver", class { constructor(private cb: (e: { isIntersecting: boolean }[]) => void) {} observe() { queueMicrotask(() => this.cb([{ isIntersecting: true }])); } disconnect() {} });
    mount({ id: "s", kind: "image", export_policy: "sensitive", size_bytes: 10 });
    mount({ id: "b", kind: "image", export_policy: "allow", size_bytes: 9_000_000 });
    mount({ id: "v", kind: "video", export_policy: "allow", size_bytes: 10 });
    await act(async () => { await Promise.resolve(); });
    expect(h.contentBlob).not.toHaveBeenCalled();
  });
});
