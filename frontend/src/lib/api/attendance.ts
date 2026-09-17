import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";

interface ApiAttendanceSummary {
  monthLabel: string;
  periodYear: number;
  periodMonth: number; // 1-12
  monthlySummary: { label: string; percent: number | null; presentDays?: number; totalDays?: number }[];
  /** Only present when all=true — year-grouped month blocks for the
   * profile panel's full-history year selector. */
  years?: {
    year: number;
    months: { label: string; month: number; year: number; percent: number | null; presentDays?: number; totalDays?: number }[];
  }[];
  days: { day: number; status: string }[];
}

export interface CalendarDay {
  day: number;
  weekday: number; // 0 = Monday .. 6 = Sunday, for the profile-attendance-panel's Mon-first grid
  status: "present" | "absent" | "none";
}

export interface AttendanceYearBlock {
  year: number;
  months: { label: string; month: number; year: number; percent: number; presentDays?: number; totalDays?: number }[];
}

export interface AttendanceSummary {
  monthLabel: string;
  periodYear: number;
  periodMonth: number;
  monthlySummary: { label: string; percent: number; presentDays?: number; totalDays?: number }[];
  /** Year-grouped overview (all=true responses only). */
  years: AttendanceYearBlock[];
  days: CalendarDay[];
}

/** The backend only returns rows for days actually marked (sparse) — this
 * fills in every day of the target month (1..daysInMonth) so the calendar
 * grid in ProfileAttendancePanel renders a complete, correctly-aligned month
 * regardless of which days have attendance records yet. Takes the target
 * month explicitly (periodYear/periodMonth from the response) rather than
 * assuming "today's month" — the detail view can show any of the last 6
 * months, not just the current one. */
function toCalendarDays(days: ApiAttendanceSummary["days"], periodYear: number, periodMonth: number): CalendarDay[] {
  const monthIndex = periodMonth - 1; // JS Date months are 0-indexed
  const daysInMonth = new Date(periodYear, monthIndex + 1, 0).getDate();
  const byDay = new Map(days.map((d) => [d.day, d.status]));

  return Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const jsWeekday = new Date(periodYear, monthIndex, day).getDay(); // 0 = Sunday
    const weekday = (jsWeekday + 6) % 7; // 0 = Monday
    const status = byDay.get(day);
    return {
      day,
      weekday,
      status: status === "present" ? "present" : status === "absent" ? "absent" : "none",
    };
  });
}

function mapSummary(raw: ApiAttendanceSummary): AttendanceSummary {
  return {
    monthLabel: raw.monthLabel,
    periodYear: raw.periodYear,
    periodMonth: raw.periodMonth,
    monthlySummary: raw.monthlySummary.map((m) => ({
      label: m.label,
      percent: m.percent ?? 0,
      presentDays: m.presentDays,
      totalDays: m.totalDays,
    })),
    years: (raw.years ?? []).map((y) => ({
      year: y.year,
      months: y.months.map((m) => ({
        label: m.label,
        month: m.month,
        year: m.year,
        percent: m.percent ?? 0,
        presentDays: m.presentDays,
        totalDays: m.totalDays,
      })),
    })),
    days: toCalendarDays(raw.days, raw.periodYear, raw.periodMonth),
  };
}

/** `monthsAgo`: 0 = the current month, counting back — lets the detail
 * view follow whichever month was clicked. `all`: fetch the ENTIRE
 * enrollment/joining window and include the year-grouped overview for
 * the profile panel's full-history view. */
export function useStudentAttendanceSummary(studentId: string, monthsAgo = 0, all = false) {
  return useQuery({
    queryKey: ["students", studentId, "attendance-summary", monthsAgo, all],
    queryFn: () =>
      apiFetch<ApiAttendanceSummary>(`/students/${studentId}/attendance/summary`, { query: { monthsAgo, all: all || undefined } }).then(mapSummary),
    enabled: !!studentId,
  });
}

export function useTeacherAttendanceSummary(teacherId: string, monthsAgo = 0, all = false) {
  return useQuery({
    queryKey: ["teachers", teacherId, "attendance-summary", monthsAgo, all],
    queryFn: () => apiFetch<ApiAttendanceSummary>(`/teachers/${teacherId}/attendance`, { query: { monthsAgo, all: all || undefined } }).then(mapSummary),
    enabled: !!teacherId,
  });
}

// ---------------------------------------------------------------------------
// Custom date-range summary (profile panels' from–to search)
// ---------------------------------------------------------------------------

export interface AttendanceRangeSummary {
  from: string;
  to: string;
  presentDays: number;
  absentDays: number;
  otherDays: number;
  markedDays: number;
  rate: number | null;
  days: { date: string; weekday: string; status: string }[];
}

/** Exact present/absent day counts for any window the user picks —
 * powered by the same summary endpoints' from/to mode. */
export function useAttendanceRange(
  entityType: "student" | "teacher",
  entityId: string,
  range: { from: string; to: string } | null,
) {
  return useQuery({
    queryKey: ["attendance-range", entityType, entityId, range?.from, range?.to],
    queryFn: () =>
      apiFetch<AttendanceRangeSummary>(
        entityType === "student" ? `/students/${entityId}/attendance/summary` : `/teachers/${entityId}/attendance`,
        { query: { from: range!.from, to: range!.to } },
      ),
    enabled: !!entityId && !!range,
  });
}

// ---------------------------------------------------------------------------
// Marking attendance (class roster + teacher daily roll)
// ---------------------------------------------------------------------------

export interface ApiStudentAttendanceRow {
  id: string;
  studentId: string;
  studentName: string;
  classSectionId: string;
  date: string;
  status: "PRESENT" | "ABSENT" | "LATE" | "LEAVE";
  remarks: string | null;
}

export interface ApiTeacherAttendanceRow {
  id: string;
  teacherId: string;
  teacherName: string;
  date: string;
  status: "PRESENT" | "ABSENT" | "LATE" | "LEAVE";
  remarks: string | null;
}

export function useClassAttendance(classSectionId: string, date: string) {
  return useQuery({
    queryKey: ["attendance", "class", classSectionId, date],
    queryFn: () => apiFetch<ApiStudentAttendanceRow[]>("/attendance/students", { query: { classSectionId, date, pageSize: 100 } }),
    enabled: !!classSectionId && !!date,
  });
}

/** Every attendance record for a class within a date range — the
 * mark-attendance calendar uses it to tint each day that already has
 * records (green), so the user sees at a glance which dates are done.
 * Uses the backend's from/to range filter; pageSize 500 covers a month
 * (31 days x roster) comfortably. */
export function useClassAttendanceRange(classSectionId: string, from: string, to: string) {
  return useQuery({
    queryKey: ["attendance", "class-range", classSectionId, from, to],
    queryFn: () =>
      apiFetch<ApiStudentAttendanceRow[]>("/attendance/students", { query: { classSectionId, from, to, pageSize: 500 } }),
    enabled: !!classSectionId && !!from && !!to,
  });
}

export function useTeacherAttendanceForDate(date: string, campusId?: string) {
  return useQuery({
    queryKey: ["attendance", "teachers", date, campusId],
    queryFn: () => apiFetch<ApiTeacherAttendanceRow[]>("/attendance/teachers", { query: { date, pageSize: 100, campusId } }),
    enabled: !!date,
  });
}

export function useMarkStudentAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { classSectionId: string; date: string; marks: { studentId: string; status: string; remarks?: string }[] }) =>
      apiFetch("/attendance/students", { method: "POST", body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["attendance"] }),
  });
}

export function useMarkTeacherAttendance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { date: string; marks: { teacherId: string; status: string; remarks?: string }[] }) =>
      apiFetch("/attendance/teachers", { method: "POST", body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["attendance"] }),
  });
}
