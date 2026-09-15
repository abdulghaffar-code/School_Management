import type { PeriodSlot } from "./types";

/** Every weekday, in calendar order. The school's actual operating days
 * are a subset of this, set on Settings, Academic Schedules. */
export const ALL_WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Parses a "Month Year" label (as produced by getMonthYearOptions) back
 * into the {year, month} shape the backend's period schedule version API
 * expects (effectiveMonth is 1-indexed). */
export function parseMonthYear(monthYear: string): { year: number; month: number } {
  const [monthName, yearStr] = monthYear.split(" ");
  const monthIndex = MONTH_NAMES.indexOf(monthName);
  return { year: Number(yearStr), month: monthIndex + 1 };
}

export function formatMonthYear(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1] ?? "?"} ${year}`;
}

export function timeToMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime24(totalMinutes: number) {
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function minutesToTime12(totalMinutes: number) {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${meridiem}`;
}

export interface PeriodScheduleParams {
  startTime: string;
  periodDuration: number;
  totalPeriods: number;
  breakAfterPeriod: number;
  breakDuration: number;
  /** Whether to insert the recess at all — defaults to true so any
   * existing caller that doesn't pass this keeps today's always-on
   * behavior. */
  includeBreak?: boolean;
}

/** Builds a sequence of teaching periods (plus, optionally, one recess)
 * from a start time and structural parameters. Shared by the Configure
 * Master Period modal's live preview and any saved period schedule block. */
export function buildPeriodSequence({
  startTime,
  periodDuration,
  totalPeriods,
  breakAfterPeriod,
  breakDuration,
  includeBreak = true,
}: PeriodScheduleParams): PeriodSlot[] {
  const slots: PeriodSlot[] = [];
  let cursor = timeToMinutes(startTime);
  for (let i = 1; i <= totalPeriods; i++) {
    const start = minutesToTime24(cursor);
    cursor += periodDuration;
    slots.push({ label: `P${i}`, start, end: minutesToTime24(cursor) });
    if (includeBreak && i === breakAfterPeriod) {
      const breakStart = minutesToTime24(cursor);
      cursor += breakDuration;
      slots.push({ label: "Recess", start: breakStart, end: minutesToTime24(cursor), isBreak: true });
    }
  }
  return slots;
}

/** A wide range of "Month Year" labels, e.g. "July 2026", centered on
 * today, for picking when a period schedule takes effect. */
export function getMonthYearOptions(monthsBack = 24, monthsForward = 36): string[] {
  const now = new Date();
  const options: string[] = [];
  for (let i = -monthsBack; i <= monthsForward; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    options.push(`${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`);
  }
  return options;
}

export function getCurrentMonthYear(): string {
  const now = new Date();
  return `${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;
}

/** The "Month Year" label of the month right after (year, month) — used
 * to default a new schedule's "Starts From" when it's based on a previous
 * schedule's flow (the new one naturally takes over the following month). */
export function nextMonthYearLabel(year: number, month: number): string {
  // Date months are 0-indexed, so passing the 1-indexed month through
  // unchanged already lands on the NEXT month.
  const d = new Date(year, month, 1);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

export interface InferredDayFlow {
  totalPeriods: number;
  duration: number;
  startTime: string;
  includeBreak: boolean;
  breakAfterPeriod: number;
  breakDuration: number;
}

/** Reverse-engineers a saved schedule's "flow" — the same parameter set
 * the Configure Master Period modal takes as input (period count, duration,
 * start time, recess placement) — from one day's worth of its periods.
 * Returns null when the day has no teaching periods at all. Assumes a
 * uniform period duration (the modal's own output), so hand-tuned odd
 * lengths infer to the first period's duration. */
export function inferDayFlow(periods: PeriodSlot[]): InferredDayFlow | null {
  const teaching = periods.filter((p) => !p.isBreak);
  if (teaching.length === 0) return null;

  const first = teaching[0];
  const duration = timeToMinutes(first.end) - timeToMinutes(first.start);

  const breakIndex = periods.findIndex((p) => p.isBreak);
  let includeBreak = false;
  let breakAfterPeriod = teaching.length;
  let breakDuration = 30;
  if (breakIndex >= 0) {
    includeBreak = true;
    breakAfterPeriod = periods.slice(0, breakIndex).filter((p) => !p.isBreak).length;
    const recess = periods[breakIndex];
    breakDuration = timeToMinutes(recess.end) - timeToMinutes(recess.start);
  }

  return {
    totalPeriods: teaching.length,
    duration: Math.max(duration, 1),
    startTime: first.start,
    includeBreak,
    breakAfterPeriod: Math.max(breakAfterPeriod, 1),
    breakDuration: Math.max(breakDuration, 1),
  };
}
