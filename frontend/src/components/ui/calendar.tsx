"use client";

import { useEffect, useMemo, useState } from "react";
import { Select } from "./form";
import { Icon } from "./icon";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toIso(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseIso(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { year: y, month: m - 1, day: d };
}

/** Visual state of one day cell. Precedence: selection > blocked >
 * holiday > recorded > non-working (Sunday) > today > plain. */
type DayState = "plain" | "recorded" | "holiday" | "off" | "blocked";

const DAY_STATE_CLASSES: Record<DayState, string> = {
  plain: "text-navy-900 hover:bg-slate-100",
  recorded: "bg-good-bg font-bold text-good hover:bg-good-bg/70",
  holiday: "bg-warning-bg font-bold text-warning hover:bg-warning-bg/70",
  off: "bg-slate-50 text-slate-400",
  blocked: "cursor-not-allowed text-slate-300 line-through hover:bg-transparent",
};

/** A full month-view calendar for picking any date — year and month are
 * both directly selectable (not just prev/next), so jumping to, say,
 * "March 2024" takes one interaction, not thirty clicks. Days tell their
 * story at a glance: green = attendance recorded, amber = holiday,
 * grey = non-working day (e.g. Sunday). */
export function Calendar({
  value,
  onChange,
  markedDates,
  holidayDates,
  nonWorkingWeekdays = [6],
  disabledDates,
  onVisibleMonthChange,
}: {
  /** Selected date, "YYYY-MM-DD". */
  value: string;
  onChange: (iso: string) => void;
  /** Optional day -> marker color, for the currently displayed month only
   * (e.g. to show which days already have attendance recorded). */
  markedDates?: Record<number, string>;
  /** ISO dates ("YYYY-MM-DD") of holidays — tinted amber with the name
   * as a tooltip. */
  holidayDates?: Set<string>;
  /** JS weekdays (0 = Sunday) treated as non-working — tinted grey.
   * Defaults to Sundays only. */
  nonWorkingWeekdays?: number[];
  /** Optional per-date block check (e.g. holidays, non-working days) — a
   * blocked day renders muted/struck-through, isn't clickable, and shows
   * its reason as a tooltip. */
  disabledDates?: (iso: string) => { blocked: boolean; reason?: string };
  /** Reports the month the user is browsing (from its 1st) so parents
   * can fetch that month's markers/holidays lazily. */
  onVisibleMonthChange?: (year: number, monthIndex0: number) => void;
}) {
  const selected = parseIso(value);
  const [viewYear, setViewYear] = useState(selected.year);
  const [viewMonth, setViewMonth] = useState(selected.month);

  // If the selected date changes from outside (e.g. a "Jump to Today"
  // button), bring the visible month/year along with it.
  useEffect(() => {
    setViewYear(selected.year);
    setViewMonth(selected.month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Report the visible month upward (on change + on mount) so the parent
  // can fetch that month's attendance markers / holidays.
  useEffect(() => {
    onVisibleMonthChange?.(viewYear, viewMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewYear, viewMonth]);

  const today = new Date();
  const todayIso = toIso(today.getFullYear(), today.getMonth(), today.getDate());

  const currentYear = today.getFullYear();
  const years = Array.from({ length: 18 }, (_, i) => currentYear - 15 + i);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstOfMonthWeekday = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7; // 0 = Monday

  const holidaySet = useMemo(() => holidayDates ?? new Set<string>(), [holidayDates]);
  const jsNonWorking = useMemo(() => new Set(nonWorkingWeekdays), [nonWorkingWeekdays]);

  const changeMonth = (delta: number) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    setViewMonth(m);
    setViewYear(y);
  };

  return (
    <div className="rounded-xl border border-border bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => changeMonth(-1)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
          aria-label="Previous month"
        >
          <Icon name="chevron-left" size={16} />
        </button>
        <div className="flex flex-1 gap-2">
          <Select value={String(viewMonth)} onChange={(e) => setViewMonth(Number(e.target.value))} className="py-2 text-sm font-semibold">
            {MONTH_NAMES.map((name, index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </Select>
          <Select value={String(viewYear)} onChange={(e) => setViewYear(Number(e.target.value))} className="max-w-[110px] py-2 text-sm font-semibold">
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </Select>
        </div>
        <button
          type="button"
          onClick={() => changeMonth(1)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
          aria-label="Next month"
        >
          <Icon name="chevron-right" size={16} />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-semibold uppercase tracking-wide text-muted">
        {WEEKDAY_LABELS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>

      <div className="mt-1.5 grid grid-cols-7 gap-1">
        {Array.from({ length: firstOfMonthWeekday }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
          const iso = toIso(viewYear, viewMonth, day);
          const isSelected = iso === value;
          const isToday = iso === todayIso;
          const markColor = markedDates?.[day];
          const disabled = disabledDates?.(iso);
          const jsWeekday = new Date(viewYear, viewMonth, day).getDay();
          // Blocked wins (can't be interacted with at all), then holiday,
          // then recorded, then non-working grey.
          const state: DayState = disabled?.blocked
            ? "blocked"
            : holidaySet.has(iso)
              ? "holiday"
              : markedDates?.[day]
                ? "recorded"
                : jsNonWorking.has(jsWeekday)
                  ? "off"
                  : "plain";
          return (
            <button
              key={day}
              type="button"
              disabled={disabled?.blocked}
              title={
                disabled?.blocked
                  ? disabled.reason
                  : holidaySet.has(iso)
                    ? "Holiday"
                    : markedDates?.[day]
                      ? "Attendance recorded"
                      : undefined
              }
              onClick={() => onChange(iso)}
              className={`relative flex h-9 w-9 items-center justify-center rounded-lg text-sm font-medium transition-colors ${
                isSelected ? "bg-brand-500 text-white" : DAY_STATE_CLASSES[state]
              } ${isToday && !isSelected ? "ring-2 ring-brand-500 ring-offset-1" : ""}`}
            >
              {day}
              {markColor && !isSelected && state === "plain" && (
                <span className="absolute bottom-1 h-1 w-1 rounded-full" style={{ backgroundColor: markColor }} />
              )}
            </button>
          );
        })}
      </div>

      {/* Legend — the color coding is only useful if it's explained. */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-2.5 text-[11px] font-medium text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded bg-good-bg ring-1 ring-good/40" /> Attendance marked
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded bg-warning-bg ring-1 ring-warning/40" /> Holiday
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded bg-slate-100 ring-1 ring-slate-200" /> Off day
        </span>
      </div>

      {value !== todayIso && (
        <button
          type="button"
          onClick={() => onChange(todayIso)}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border py-2 text-xs font-semibold text-brand-600 hover:bg-brand-50"
        >
          <Icon name="calendar-check" size={13} />
          Jump to Today
        </button>
      )}
    </div>
  );
}
