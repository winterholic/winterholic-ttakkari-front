import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { GamePlay } from "../../api/gameTypes";
import { GamePlayer } from "./GamePlayer";

const play = { url: "https://games.example/p/t", origin: "https://games.example", sandbox: "allow-scripts", build_id: "b1", build_seq: 1, bundle_sha256: "abc" } as unknown as GamePlay;
const mount = () => render(<GamePlayer play={play} loading={false} error={null} onRestart={() => {}} onCaptured={() => {}} buildTitle="v1" />);

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("게임 주소에 연결하지 못하면 브라우저 기본 오류 화면 대신 앱 오류와 다시 열기를 보인다", async () => {
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))));
  const { container } = mount();
  expect(await screen.findByText("게임 화면에 연결하지 못했어요")).toBeTruthy();
  expect(screen.getByRole("button", { name: "다시 열기" })).toBeTruthy();
  expect(container.querySelector("iframe")).toBeNull();
});

it("연결되면 iframe 을 그대로 둔다", async () => {
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(null))));
  const { container } = mount();
  await waitFor(() => expect(container.querySelector("iframe")).not.toBeNull());
  expect(screen.queryByText("게임 화면에 연결하지 못했어요")).toBeNull();
});
