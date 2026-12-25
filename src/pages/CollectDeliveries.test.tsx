import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import type { CollectDelivery } from "../api/collector";

const api = vi.hoisted(() => ({ jobs: vi.fn(), deliveries: vi.fn(), reconcile: vi.fn() }));
vi.mock("../api/collector", async (importOriginal) => ({
  ...await importOriginal<typeof import("../api/collector")>(),
  collectJobs: api.jobs,
  collectDeliveries: api.deliveries,
  reconcileCollectDelivery: api.reconcile,
}));
import { CollectPage } from "./CollectPage";

const delivery = (id: string, status: string): CollectDelivery => ({
  outbox_id: id, job_id: "fixture-job", sink: "knowledge", status,
  attempts: 2, not_before: null, last_error: null,
  created_at: "2026-12-24T00:00:00Z", delivered_at: null, outcome: null,
});
const mount = async (rows: CollectDelivery[]) => {
  api.deliveries.mockImplementation(async (_scope: unknown, status?: string) => {
    const items = rows.filter((row) => !status || row.status === status);
    return { items, offset: 0, limit: 30, total: items.length };
  });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={["/collect?view=runs"]}><CollectPage /></MemoryRouter>
  </QueryClientProvider>);
  const panel = await screen.findByRole("region", { name: "전달 결과" });
  await waitFor(() => expect(within(panel).queryByText("전달 결과를 읽는 중")).toBeNull());
  return within(panel);
};
beforeEach(() => {
  vi.resetAllMocks();
  api.jobs.mockResolvedValue({ jobs: [], next_cursor: null });
});
afterEach(cleanup);

it("결과 확인 필요 상태만 서버 필터로 조회할 수 있다", async () => {
  const panel = await mount([delivery("unknown-1", "delivery_unknown"), delivery("failed-1", "failed")]);
  fireEvent.click(panel.getByRole("combobox", { name: /상태/ }));
  fireEvent.click(panel.getByRole("option", { name: "결과 확인 필요" }));
  await waitFor(() => expect(api.deliveries).toHaveBeenLastCalledWith(undefined, "delivery_unknown", 0));
  await waitFor(() => expect(panel.queryByText("실패", { selector: "span" })).toBeNull());
  expect(panel.getAllByRole("button", { name: "상태 점검" })).toHaveLength(1);
});

it("실패 필터에서 재전달 점검 후 행이 사라져도 결과를 알려 준다", async () => {
  const row = delivery("failed-1", "failed");
  const panel = await mount([row]);
  fireEvent.click(panel.getByRole("combobox", { name: /상태/ }));
  fireEvent.click(panel.getByRole("option", { name: "실패" }));
  await waitFor(() => expect(api.deliveries).toHaveBeenLastCalledWith(undefined, "failed", 0));
  api.reconcile.mockImplementation(async () => {
    row.status = "pending";
    return { state: "reopened", status: "pending" };
  });
  fireEvent.click(await panel.findByRole("button", { name: "상태 점검" }));
  await panel.findByText("표시할 전달 결과가 없어요.");
  expect(api.reconcile).toHaveBeenCalledExactlyOnceWith("failed-1", undefined);
  expect(panel.getByRole("status").textContent).toContain("다시 전달하도록 열었어요.");
  expect(panel.getByRole("combobox", { name: /상태/ }).textContent).toContain("실패");
});
