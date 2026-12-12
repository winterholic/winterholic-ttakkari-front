import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import koLocale from "@fullcalendar/core/locales/ko";
import type { DatesSetArg, DayCellContentArg, EventClickArg } from "@fullcalendar/core";
import { listEvents, listHolidays } from "../api/client";
import { EventDialog } from "../features/planner/EventDialog";
import type { EditorTarget } from "../features/planner/EventDialog";
import { seoulNow, seoulToday, toFcEvent, toFcHoliday, visibleRange } from "../features/planner/dates";
import { formatLunarDateCompact, lunarDate } from "../features/planner/lunar";
import { ErrorState } from "../features/viewer/screenStates";
import { PageHeader } from "../shell/PageHeader";
import { Icon } from "../ui/Icon";
import "./planner.css";

type ViewId = "dayGridMonth" | "timeGridWeek" | "listMonth";
const VIEWS: { id: ViewId; label: string }[] = [
  { id: "dayGridMonth", label: "월" },
  { id: "timeGridWeek", label: "주" },
  { id: "listMonth", label: "목록" },
];
/** 주소의 ?view= 값. 월은 기본이라 주소에 쓰지 않는다. */
const VIEW_PARAM: Record<ViewId, string> = { dayGridMonth: "month", timeGridWeek: "week", listMonth: "list" };
export const viewFromParam = (value: string | null): ViewId => VIEWS.find((v) => VIEW_PARAM[v.id] === value)?.id ?? "dayGridMonth";
const PLUGINS = [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin];
const LUNAR_DISPLAY_KEY = "tk-calendar-lunar-display";

/**
 * 캘린더(ADR 0008). FullCalendar 를 timeZone="UTC" 로 두고 서버가 준 서울 벽시계 문자열을 그대로 먹여, 기기 시간대와 상관없이
 * 서울 시각이 보이게 한다. 한국 공휴일은 서버(holidays 패키지)가 주고, 날짜 숫자와 이름을 빨갛게 그린다.
 */
export function CalendarPage() {
  const cal = useRef<FullCalendar>(null);
  const [showLunar, setShowLunar] = useState(() => localStorage.getItem(LUNAR_DISPLAY_KEY) !== "false");
  const [title, setTitle] = useState("");
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  // 일정 알림을 누르면 `/calendar?event=<id>&date=YYYY-MM-DD` 로 새로 열린다(서비스 워커가 창을 이동시킨다).
  // 그 날짜에서 시작해 일정을 열어 두고, 새로고침해도 다시 열리지 않게 주소에서 지운다.
  const [params, setParams] = useSearchParams();
  // 보기는 주소가 원본이다. 목록 링크로 들어와도, 뒤로 가기로 돌아와도 그 보기가 열린다.
  const view = viewFromParam(params.get("view"));
  const [linked] = useState(() => {
    const date = params.get("date");
    return { eventId: params.get("event"), date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined };
  });
  const [editor, setEditor] = useState<EditorTarget | null>(() => (linked.eventId ? { mode: "edit", eventId: linked.eventId } : null));
  useEffect(() => {
    // view 같은 다른 쿼리는 남기고 알림 진입용 값만 지운다.
    if (linked.eventId) setParams((prev) => { const next = new URLSearchParams(prev); next.delete("event"); next.delete("date"); return next; }, { replace: true });
  }, [linked, setParams]);
  useEffect(() => {
    const api = cal.current?.getApi();
    if (api && api.view.type !== view) api.changeView(view);
  }, [view]);
  const selectView = (id: ViewId) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (id === "dayGridMonth") next.delete("view");
      else next.set("view", VIEW_PARAM[id]);
      return next;
    });

  const events = useQuery({
    queryKey: ["calendar", "events", range?.from, range?.to],
    queryFn: () => listEvents(range!.from, range!.to),
    enabled: !!range,
    placeholderData: (prev) => prev,
  });
  const holidays = useQuery({
    queryKey: ["calendar", "holidays", range?.from, range?.to],
    queryFn: () => listHolidays(range!.from, range!.to),
    enabled: !!range,
    staleTime: 24 * 3_600_000,
    placeholderData: (prev) => prev,
  });

  const holidayDates = useMemo(() => new Set(holidays.data?.holidays.map((h) => h.date)), [holidays.data]);
  const fcEvents = useMemo(
    () => [...(holidays.data?.holidays.map(toFcHoliday) ?? []), ...(events.data?.events.map(toFcEvent) ?? [])],
    [events.data, holidays.data],
  );

  const api = () => cal.current?.getApi();
  const onDates = (a: DatesSetArg) => {
    setTitle(a.view.title);
    setRange(visibleRange(a.start, a.end));
  };
  const dateClass = (date: Date) => {
    const iso = date.toISOString().slice(0, 10);
    return [holidayDates.has(iso) || date.getUTCDay() === 0 ? "tk-cal-day--red" : "", date.getUTCDay() === 6 ? "tk-cal-day--sat" : ""].filter(Boolean);
  };
  const onEventClick = (a: EventClickArg) => {
    a.jsEvent.preventDefault();
    const id = a.event.extendedProps.eventId as string | undefined;
    if (id) setEditor({ mode: "edit", eventId: id });
  };
  const toggleLunar = (enabled: boolean) => {
    setShowLunar(enabled);
    localStorage.setItem(LUNAR_DISPLAY_KEY, String(enabled));
  };
  const hasError = events.isError || holidays.isError;

  return (
    <div className="tk-screen planner-cal">
      <PageHeader
        title="캘린더"
        actions={
          <button className="tk-button tk-button--sm tk-button--primary" type="button" onClick={() => setEditor({ mode: "create", date: seoulToday() })}>
            <Icon name="plus" />
            일정
          </button>
        }
      />
      <div className="planner-cal__bar">
        <div className="planner-cal__nav">
          <button className="tk-icon-button" type="button" aria-label="이전" onClick={() => api()?.prev()}>
            <Icon name="chevron-left" />
          </button>
          <button className="tk-button tk-button--sm tk-button--ghost" type="button" onClick={() => api()?.today()}>
            오늘
          </button>
          <button className="tk-icon-button" type="button" aria-label="다음" onClick={() => api()?.next()}>
            <Icon name="chevron-right" />
          </button>
          <h2 className="planner-cal__title" aria-live="polite">
            {title}
          </h2>
        </div>
        <div className="planner-cal__controls">
          <div className="tk-segmented" role="radiogroup" aria-label="보기">
            {VIEWS.map((v) => (
              <label key={v.id}>
                <input type="radio" name="cal-view" checked={view === v.id} onChange={() => selectView(v.id)} />
                {v.label}
              </label>
            ))}
          </div>
          <label className="tk-switch planner-cal__lunar-toggle">
            <input type="checkbox" role="switch" checked={showLunar} onChange={(event) => toggleLunar(event.target.checked)} />
            음력
          </label>
        </div>
      </div>
      {hasError && (
        <ErrorState
          error={events.error ?? holidays.error}
          what="일정"
          onRetry={() => {
            void events.refetch();
            void holidays.refetch();
          }}
        />
      )}
      <div className="tk-screen__body planner-cal__body">
        <FullCalendar
          ref={cal}
          plugins={PLUGINS}
          locale={koLocale}
          timeZone="UTC"
          now={seoulNow}
          initialView={view}
          initialDate={linked.date}
          headerToolbar={false}
          height="100%"
          firstDay={0}
          fixedWeekCount={false}
          dayMaxEvents={3}
          moreLinkClick="popover"
          nowIndicator
          navLinks={false}
          events={fcEvents}
          eventDisplay="block"
          displayEventEnd={false}
          eventTimeFormat={{ hour: "numeric", minute: "2-digit", hour12: false }}
          slotLabelFormat={{ hour: "numeric", minute: "2-digit", hour12: false }}
          slotMinTime="06:00:00"
          scrollTime="08:00:00"
          views={{ timeGridWeek: { dayHeaderFormat: { weekday: "short", day: "numeric" } } }}
          allDayText="종일"
          noEventsText="이 달에는 일정이 없어요"
          dayHeaderClassNames={(a) => dateClass(a.date)}
          dayCellClassNames={(a) => dateClass(a.date)}
          dayCellContent={(a: DayCellContentArg) => {
            const day = a.dayNumberText.replace("일", "");
            const date = a.date.toISOString().slice(0, 10);
            const compact = showLunar && a.view.type === "dayGridMonth" ? formatLunarDateCompact(lunarDate(date)) : null;
            return (
              <span className="planner-cal__day-content">
                <span className="planner-cal__day-num">{day}</span>
                {compact ? <span className="planner-cal__lunar" aria-label={compact}>{compact}</span>
                  : showLunar && a.view.type === "dayGridMonth" && <span className="planner-cal__lunar" aria-hidden="true">&nbsp;</span>}
              </span>
            );
          }}
          datesSet={onDates}
          eventClick={onEventClick}
          dateClick={(a) => setEditor({ mode: "create", date: a.dateStr.slice(0, 10), time: a.allDay ? undefined : a.dateStr.slice(11, 16) })}
        />
      </div>
      <EventDialog target={editor} onClose={() => setEditor(null)} showLunar={showLunar} />
    </div>
  );
}
