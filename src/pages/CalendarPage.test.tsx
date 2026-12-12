import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { CalendarPage, viewFromParam } from "./CalendarPage";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<object>()),
  listEvents: vi.fn().mockResolvedValue({ events: [] }),
  listHolidays: vi.fn().mockResolvedValue({ holidays: [] }),
}));
vi.mock("../shell/PageHeader", () => ({ PageHeader: () => <header>캘린더</header> }));
vi.mock("../features/planner/EventDialog", () => ({ EventDialog: () => null }));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it("실제 FullCalendar에서 음력을 끄면 기존 날짜의 음력 DOM도 즉시 사라진다", async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={["/calendar?date=2026-10-13"]}><CalendarPage /></MemoryRouter></QueryClientProvider>);
  const toggle = screen.getByRole("switch", { name: "음력" });
  await waitFor(() => expect(document.querySelectorAll(".planner-cal__lunar").length).toBeGreaterThan(0));
  fireEvent.click(toggle);
  expect((toggle as HTMLInputElement).checked).toBe(false);
  await waitFor(() => expect(document.querySelectorAll(".planner-cal__lunar")).toHaveLength(0));
  expect(localStorage.getItem("tk-calendar-lunar-display")).toBe("false");
  fireEvent.click(toggle);
  await waitFor(() => expect(document.querySelectorAll(".planner-cal__lunar").length).toBeGreaterThan(0));
});

function Probe() {
  const loc = useLocation();
  const navigate = useNavigate();
  return <><output data-testid="search">{loc.search}</output><button onClick={() => navigate(-1)}>뒤로</button></>;
}
const mountAt = (url: string) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={[url]}><Probe /><CalendarPage /></MemoryRouter></QueryClientProvider>);
};

it("view 쿼리를 보기로 해석하고 알 수 없는 값은 월로 둔다", () => {
  expect(viewFromParam("list")).toBe("listMonth");
  expect(viewFromParam("week")).toBe("timeGridWeek");
  expect(viewFromParam("month")).toBe("dayGridMonth");
  expect(viewFromParam(null)).toBe("dayGridMonth");
  expect(viewFromParam("agenda")).toBe("dayGridMonth");
});

it("?view=list 로 열면 목록 보기가 열리고 목록이 선택돼 있다", async () => {
  mountAt("/calendar?view=list");
  await waitFor(() => expect(document.querySelector(".fc-list")).not.toBeNull());
  expect(document.querySelector(".fc-daygrid")).toBeNull();
  expect((screen.getByRole("radio", { name: "목록" }) as HTMLInputElement).checked).toBe(true);
});

it("보기를 바꾸면 주소에 반영되고, 뒤로 가기로 이전 보기가 돌아온다", async () => {
  mountAt("/calendar");
  await waitFor(() => expect(document.querySelector(".fc-daygrid")).not.toBeNull());
  fireEvent.click(screen.getByRole("radio", { name: "주" }));
  await waitFor(() => expect(screen.getByTestId("search").textContent).toBe("?view=week"));
  await waitFor(() => expect(document.querySelector(".fc-timegrid")).not.toBeNull());
  fireEvent.click(screen.getByRole("radio", { name: "월" }));
  await waitFor(() => expect(screen.getByTestId("search").textContent).toBe(""));
  fireEvent.click(screen.getByRole("button", { name: "뒤로" }));
  await waitFor(() => expect(screen.getByTestId("search").textContent).toBe("?view=week"));
  await waitFor(() => expect(document.querySelector(".fc-timegrid")).not.toBeNull());
  expect((screen.getByRole("radio", { name: "주" }) as HTMLInputElement).checked).toBe(true);
});

it("알림 진입 쿼리(event·date)를 지워도 view 는 남는다", async () => {
  mountAt("/calendar?view=list&event=e1&date=2026-10-13");
  await waitFor(() => expect(screen.getByTestId("search").textContent).toBe("?view=list"));
});
