"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icon";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toISO(year: number, month: number, day: number) {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function parseISO(value?: string) {
  if (!value) return null;
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [year, month, day] = parts;
  return { year, month: month - 1, day };
}

function formatDisplay(value?: string) {
  const parsed = parseISO(value);
  if (!parsed) return "";
  const date = new Date(parsed.year, parsed.month, parsed.day);
  return date.toLocaleDateString("en-US", { day: "2-digit", month: "long", year: "numeric" });
}

/** Converts an ISO date (YYYY-MM-DD) into the compact "15 Mar 2008" style
 * used across student and teacher records in this app. */
export function formatDateCompact(value?: string) {
  const parsed = parseISO(value);
  if (!parsed) return "";
  const date = new Date(parsed.year, parsed.month, parsed.day);
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

const today = new Date();

/** A self contained date field: the whole control is a button, so clicking
 * anywhere on it opens a premium calendar dropdown instead of relying on a
 * native date input's tiny, browser inconsistent picker icon. */
export function DatePicker({
  value,
  onChange,
  placeholder = "Select date",
  className = "",
}: {
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const selected = parseISO(value);
  const [viewYear, setViewYear] = useState(selected?.year ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(selected?.month ?? today.getMonth());

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const openPicker = () => {
    const current = parseISO(value);
    setViewYear(current?.year ?? today.getFullYear());
    setViewMonth(current?.month ?? today.getMonth());
    setOpen(true);
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  const years = Array.from({ length: 100 }, (_, i) => today.getFullYear() - i);

  const goToMonth = (delta: number) => {
    let month = viewMonth + delta;
    let year = viewYear;
    if (month < 0) {
      month = 11;
      year -= 1;
    } else if (month > 11) {
      month = 0;
      year += 1;
    }
    setViewMonth(month);
    setViewYear(year);
  };

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : openPicker())}
        className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-white px-3.5 py-2.5 text-left text-sm text-navy-900 hover:border-brand-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
      >
        <Icon name="calendar" size={16} className="shrink-0 text-slate-400" />
        <span className={value ? "text-navy-900" : "text-slate-400"}>{value ? formatDisplay(value) : placeholder}</span>
      </button>

      {open && (
        <div className="absolute z-30 mt-2 w-[300px] rounded-xl border border-border bg-white p-4 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => goToMonth(-1)}
              aria-label="Previous month"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
            >
              <Icon name="chevron-left" size={16} />
            </button>
            <div className="flex flex-1 gap-1.5">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="flex-1 rounded-lg border border-border bg-white py-1 text-center text-sm font-semibold text-navy-900 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                {MONTHS.map((m, i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="rounded-lg border border-border bg-white py-1 text-center text-sm font-semibold text-navy-900 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => goToMonth(1)}
              aria-label="Next month"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
            >
              <Icon name="chevron-right" size={16} />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted">
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((day, index) => {
              if (day === null) return <span key={index} />;
              const isSelected = selected?.year === viewYear && selected.month === viewMonth && selected.day === day;
              const isToday = today.getFullYear() === viewYear && today.getMonth() === viewMonth && today.getDate() === day;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => {
                    onChange(toISO(viewYear, viewMonth, day));
                    setOpen(false);
                  }}
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-sm transition-colors ${
                    isSelected
                      ? "bg-brand-500 font-semibold text-white"
                      : isToday
                        ? "border border-brand-300 text-brand-600"
                        : "text-navy-900 hover:bg-brand-50"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="text-xs font-semibold text-muted hover:text-critical"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => {
                onChange(toISO(today.getFullYear(), today.getMonth(), today.getDate()));
                setOpen(false);
              }}
              className="text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
