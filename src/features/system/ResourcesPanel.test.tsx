import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SystemResources } from "../../api/client";
import { bytes, level, ResourcesPanel, uptime } from "./ResourcesPanel";

const api = vi.hoisted(() => ({ systemResources: vi.fn(), systemResourceHistory: vi.fn() }));
vi.mock("../../api/client", async (orig) => ({ ...(await orig<object>()), ...api }));

const GB = 1024 ** 3;
const sample: SystemResources = {
  collected_at: 1,
  host: { hostname: "mac.local", os: "macOS 27.0", model: "Mac17,14", boot_time: 0, uptime_seconds: 2 * 86400 + 3 * 3600 },
  cpu: { percent: 85, per_core: [95, 10], load_avg: [2.4, 2.5, 2.7], cores_logical: 2, cores_physical: 2, performance_cores: 1, efficiency_cores: 1, chip: "Apple M5 Max" },
  memory: { total: 64 * GB, used: 30 * GB, available: 34 * GB, percent: 46.9, wired: null, pressure: "normal", pressure_free_percent: 88, swap: { total: 0, used: 0, percent: 0 } },
  disks: [{ name: "내장 디스크", fstype: "apfs", mounts: ["/", "/System/Volumes/Data"], total: 1000 * GB, used: 920 * GB, free: 80 * GB, percent: 92, volumes: [{ mount: "/", used: 13 * GB }, { mount: "/System/Volumes/Data", used: 900 * GB }] }],
  network: { rx_bytes_per_sec: 5388, tx_bytes_per_sec: 3592 },
  processes: {
    top_cpu: [{ pid: 1, name: "claude", cpu_percent: 18.1, memory_bytes: 600 * 1024 ** 2 }],
    top_memory: [{ pid: 2, name: "python3.13", cpu_percent: 0.1, memory_bytes: 2 * GB }],
    ttakkari: [{ pid: 2, name: "python3.13", cpu_percent: 0.1, memory_bytes: 2 * GB, kind: "backend" }],
    ttakkari_total: { cpu_percent: 0.1, memory_bytes: 2 * GB },
  },
};

beforeEach(() => {
  api.systemResources.mockResolvedValue(sample);
  api.systemResourceHistory.mockResolvedValue({
    range: "1h", from: "2026-10-16T00:00:00Z", to: "2026-10-16T01:00:00Z", bucket_seconds: 30,
    points: [
      { timestamp: "2026-10-16T00:10:00Z", gpu_percent: 25, gpu_memory_used_bytes: 100, cpu_percent: 10, memory_used_bytes: 1000, gpu_status: "available", collection_status: "success", sample_count: 1, failed_count: 0 },
      { timestamp: "2026-10-16T00:10:30Z", gpu_percent: null, gpu_memory_used_bytes: null, cpu_percent: null, memory_used_bytes: null, gpu_status: "unavailable", collection_status: "failed", sample_count: 1, failed_count: 1 },
      { timestamp: "2026-10-16T00:11:00Z", gpu_percent: 0, gpu_memory_used_bytes: 0, cpu_percent: 1, memory_used_bytes: 1000, gpu_status: "available", collection_status: "success", sample_count: 1, failed_count: 0 },
    ],
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
  localStorage.removeItem("ttakkari:resources-tab");
  const url = new URL(window.location.href);
  url.searchParams.delete("tab");
  window.history.replaceState(null, "", url.toString());
});

function renderIt(mounted: boolean) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = (m: boolean) => <QueryClientProvider client={qc}>{m ? <ResourcesPanel /> : <p>다른 화면</p>}</QueryClientProvider>;
  const r = render(ui(mounted));
  return { rerender: (m: boolean) => r.rerender(ui(m)) };
}

async function selectResourceTab(name: string) {
  await act(async () => { screen.getByRole("tab", { name, exact: true }).click(); });
}

describe("ResourcesPanel", () => {
  it("GPU 전체 사용률·코어 수·통합 메모리를 표시한다", async () => {
    api.systemResources.mockResolvedValue({ ...sample, gpu: {
      status: "available", reason: null, model: "Apple M5 Max", cores: 40, percent: 92,
      memory_used_bytes: 2 * GB, memory_allocated_bytes: 3 * GB,
    } });
    renderIt(true);
    expect(await screen.findByRole("region", { name: "CPU 코어별 사용률" })).toBeTruthy();
    await selectResourceTab("GPU");
    const gpu = await screen.findByRole("progressbar", { name: "GPU 사용률" });
    expect(gpu.getAttribute("aria-valuenow")).toBe("92");
    expect(gpu.className).toContain("tk-progress--danger");
    expect(screen.getByText("Apple M5 Max · 40코어")).toBeTruthy();
    expect(screen.getByText(/통합 메모리 중 사용 2.0 GB · 할당 3.0 GB/)).toBeTruthy();
    expect(screen.queryByRole("region", { name: "CPU 코어별 사용률" })).toBeNull();
  });

  it("GPU 유휴 0%는 정상 값으로 표시한다", async () => {
    api.systemResources.mockResolvedValue({ ...sample, gpu: {
      status: "available", reason: null, model: "Apple M5 Max", cores: 40, percent: 0,
      memory_used_bytes: null, memory_allocated_bytes: null,
    } });
    renderIt(true);
    await selectResourceTab("GPU");
    expect((await screen.findByRole("progressbar", { name: "GPU 사용률" })).getAttribute("aria-valuenow")).toBe("0");
  });

  it("GPU 기록은 기간 전환이 되고 실패와 유휴 0% 사이를 끊어 그린다", async () => {
    api.systemResources.mockResolvedValue({ ...sample, gpu: {
      status: "available", reason: null, model: "Apple M5 Max", cores: 40, percent: 0,
      memory_used_bytes: 100, memory_allocated_bytes: 200,
    } });
    renderIt(true);
    await selectResourceTab("GPU");
    const graph = await screen.findByRole("img", { name: "GPU 전체 사용률 기록" });
    expect(graph.querySelectorAll("path[data-series='gpu']")).toHaveLength(2);
    expect(graph.querySelectorAll("circle.res-history__point")).toHaveLength(2);
    expect(screen.getByText(/전체 사용률은 40코어 중 사용한 코어 수를 뜻하지 않아요/)).toBeTruthy();
    await act(async () => { screen.getByRole("button", { name: "7일" }).click(); });
    await screen.findByRole("button", { name: "7일", pressed: true });
    expect(api.systemResourceHistory).toHaveBeenCalledWith("7d");
  });

  it.each(["unavailable", "unsupported"])("GPU %s를 유휴 상태로 그리지 않는다", async (status) => {
    api.systemResources.mockResolvedValue({ ...sample, gpu: {
      status, reason: "collection_failed", model: "Apple M5 Max", cores: 40, percent: null,
      memory_used_bytes: null, memory_allocated_bytes: null,
    } });
    renderIt(true);
    await screen.findByRole("progressbar", { name: "CPU 사용률" });
    await selectResourceTab("GPU");
    expect(screen.getByRole("region", { name: "GPU" }).textContent).toContain("—");
    expect(screen.queryByRole("progressbar", { name: "GPU 사용률" })).toBeNull();
    expect(screen.getByText(status === "unsupported" ? "이 환경에서는 GPU 모니터링을 지원하지 않아요." : "GPU 사용률을 읽을 수 없어요.")).toBeTruthy();
  });

  it("이전 서버 응답에도 나머지 지표와 GPU 안내를 표시한다", async () => {
    renderIt(true);
    await screen.findByRole("progressbar", { name: "CPU 사용률" });
    await selectResourceTab("GPU");
    expect(screen.getByText("GPU 정보를 아직 받을 수 없어요.")).toBeTruthy();
    expect(screen.queryByRole("progressbar", { name: "GPU 사용률" })).toBeNull();
  });

  it("임계치는 80% 경고, 90% 위험", () => {
    expect([level(79.9), level(80), level(89.9), level(90)]).toEqual(["ok", "warn", "warn", "danger"]);
    expect(bytes(1536)).toBe("1.5 KB");
    expect(bytes(64 * GB)).toBe("64.0 GB");
    expect(uptime(90061)).toBe("1일 1시간");
  });

  it("CPU·메모리·디스크 게이지를 임계치 색으로 그린다", async () => {
    renderIt(true);
    const cpu = await screen.findByRole("progressbar", { name: "CPU 사용률" });
    expect(cpu.className).toContain("tk-progress--warning");
    await selectResourceTab("메모리");
    expect(screen.getByRole("progressbar", { name: "메모리 사용률" }).className).not.toMatch(/warning|danger/);
    expect(screen.getByText("압력 정상")).toBeTruthy();
    await selectResourceTab("시스템");
    expect(screen.getByRole("progressbar", { name: "디스크 사용률" }).className).toContain("tk-progress--danger");
    expect(screen.getByText("백엔드")).toBeTruthy();
    expect(screen.getByText(/mac · macOS 27.0 · 켜진 지 2일 3시간/)).toBeTruthy();
  });

  it("페이지에 있는 동안만 폴링하고 벗어나면 멈춘다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const r = renderIt(true);
    await screen.findByRole("progressbar", { name: "CPU 사용률" });
    await act(() => vi.advanceTimersByTimeAsync(4100));
    expect(api.systemResources).toHaveBeenCalledTimes(2);
    r.rerender(false);
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(api.systemResources).toHaveBeenCalledTimes(2);
  });
});


describe("CPU and memory history", () => {
  it("CPU·메모리 그래프도 0과 결측을 구분하고 기간을 함께 전환한다", async () => {
    renderIt(true);
    const cpu = await screen.findByRole("img", { name: "CPU 전체 사용률 기록" });
    await selectResourceTab("메모리");
    const memory = await screen.findByRole("img", { name: "메모리 사용량 기록" });
    expect(cpu.querySelectorAll("path[data-series='cpu']")).toHaveLength(2);
    expect(memory.querySelectorAll("path[data-series='memory']")).toHaveLength(2);
    expect(within(memory).getByText("64 GiB")).toBeTruthy();
    expect(cpu.querySelectorAll("circle")).toHaveLength(2);
    await act(async () => { screen.getByRole("button", { name: "24시간" }).click(); });
    expect(api.systemResourceHistory).toHaveBeenCalledWith("24h");
    expect(screen.getAllByRole("button", { name: "24시간", pressed: true })).toHaveLength(1);
  });

  it("GPU 계측이 없어도 CPU·메모리는 기록을 그린다", async () => {
    const history = await api.systemResourceHistory();
    api.systemResourceHistory.mockResolvedValue({ ...history, points: history.points.map((p: object) => ({ ...p, gpu_percent: null })) });
    renderIt(true);
    const cpu = await screen.findByRole("img", { name: "CPU 전체 사용률 기록" });
    expect(cpu.querySelectorAll("path[data-series='cpu']")).toHaveLength(2);
    await selectResourceTab("GPU");
    expect(screen.getByText("GPU 사용률을 수집하지 못했어요.")).toBeTruthy();
  });

  it("상단 탭으로 CPU·메모리·GPU·시스템 섹션을 전환하고 로컬스토리지에 저장한다", async () => {
    renderIt(true);
    expect(document.getElementById("res-panel-memory")?.hasAttribute("inert")).toBe(true);
    expect(document.getElementById("res-panel-cpu")?.hasAttribute("inert")).toBe(false);
    const memTab = screen.getByRole("tab", { name: "메모리" });
    expect(memTab.getAttribute("aria-selected")).toBe("false");
    await act(async () => { memTab.click(); });
    expect(document.getElementById("res-panel-cpu")?.hasAttribute("inert")).toBe(true);
    expect(document.getElementById("res-panel-cpu")?.getAttribute("aria-hidden")).toBe("true");
    expect(document.getElementById("res-panel-memory")?.hasAttribute("inert")).toBe(false);
    expect(memTab.getAttribute("aria-selected")).toBe("true");
    expect(localStorage.getItem("ttakkari:resources-tab")).toBe("memory");
  });
});

