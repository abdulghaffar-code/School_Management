const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function seedFromId(id: string) {
  let sum = 0;
  for (const ch of id) sum += ch.charCodeAt(0);
  return sum;
}

export interface MonthlyAttendanceSummary {
  label: string;
  percent: number;
}

/** Deterministic per person monthly attendance percentage, ending at the
 * current month, so every student or teacher sees their own consistent
 * trend rather than one shared hardcoded set of numbers. */
export function getMonthlyAttendanceSummary(entityId: string, monthsBack = 6): MonthlyAttendanceSummary[] {
  const seed = seedFromId(entityId);
  const now = new Date();
  const result: MonthlyAttendanceSummary[] = [];

  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const percent = 88 + ((seed + i * 7) % 12);
    result.push({ label: MONTH_NAMES[d.getMonth()].slice(0, 3), percent: Math.min(100, percent) });
  }

  return result;
}

export interface DayAttendance {
  day: number;
  weekday: number;
  status: "present" | "absent" | "none";
}

/** Deterministic per person daily attendance for the current month.
 * Weekends and days later than today are left unmarked. */
export function getCurrentMonthAttendance(entityId: string): { monthLabel: string; days: DayAttendance[] } {
  const seed = seedFromId(entityId);
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekdayJs = new Date(year, month, 1).getDay();
  const firstWeekday = (firstWeekdayJs + 6) % 7;

  const days: DayAttendance[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const weekday = (firstWeekday + day - 1) % 7;
    const isWeekend = weekday === 5 || weekday === 6;
    const isFuture = day > now.getDate();
    let status: DayAttendance["status"] = "none";
    if (!isWeekend && !isFuture) {
      status = (seed + day * 3) % 10 < 8 ? "present" : "absent";
    }
    days.push({ day, weekday, status });
  }

  return { monthLabel: `${MONTH_NAMES[month]} ${year}`, days };
}

/** Academic year label derived from today's date, e.g. "2026 to 27". The
 * academic year is treated as starting in July. */
export function getAcademicYearLabel() {
  const now = new Date();
  const startYear = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear} to ${String(startYear + 1).slice(-2)}`;
}
