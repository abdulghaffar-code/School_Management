"use client";

import { useEffect, useState } from "react";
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

/** A full month-view calendar for picking any date — year and month are
 * both directly selectable (not just prev/next), so jumping to, say,
 * "March 2024" takes one interaction, not thirty clicks. */
export function Calendar({
  value,
  onChange,
  markedDates,
  disabledDates,
}: {
  /** Selected date, "YYYY-MM-DD". */
  value: string;
  onChange: (iso: string) => void;
  /** Optional day -> marker color, for the currently displayed month only
   * (e.g. to show which days already have attendance recorded). */
  markedDates?: Record<number, string>;
  /** Optional per-date block check (e.g. holidays, non-working days) — a
   * blocked day renders muted/struck-through, isn't clickable, and shows
   * its reason as a tooltip. */
  disabledDates?: (iso: string) => { blocked: boolean; reason?: string };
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

  const today = new Date();
  const todayIso = toIso(today.getFullYear(), today.getMonth(), today.getDate());

  const currentYear = today.getFullYear();
  const years = Array.from({ length: 18 }, (_, i) => currentYear - 15 + i);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstOfMonthWeekday = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7; // 0 = Monday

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
          return (
            <button
              key={day}
              type="button"
              disabled={disabled?.blocked}
              title={disabled?.blocked ? disabled.reason : undefined}
              onClick={() => onChange(iso)}
              className={`relative flex h-9 w-9 items-center justify-center rounded-lg text-sm font-medium transition-colors ${
                disabled?.blocked
                  ? "cursor-not-allowed text-slate-300 line-through hover:bg-transparent"
                  : isSelected
                    ? "bg-brand-500 text-white"
                    : isToday
                      ? "border border-brand-300 text-brand-700 hover:bg-brand-50"
                      : "text-navy-900 hover:bg-slate-100"
              }`}
            >
              {day}
              {markColor && !isSelected && (
                <span className="absolute bottom-1 h-1 w-1 rounded-full" style={{ backgroundColor: markColor }} />
              )}
            </button>
          );
        })}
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
