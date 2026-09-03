import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import type { WeeklyTimetableSlot } from "../types";

const DAY_TO_API: Record<string, string> = {
  Monday: "MONDAY",
  Tuesday: "TUESDAY",
  Wednesday: "WEDNESDAY",
  Thursday: "THURSDAY",
  Friday: "FRIDAY",
  Saturday: "SATURDAY",
  Sunday: "SUNDAY",
};
const DAY_FROM_API: Record<string, string> = Object.fromEntries(Object.entries(DAY_TO_API).map(([k, v]) => [v, k]));

/** UI shows Title Case weekdays ("Monday"); the backend's DAY_ENUM is
 * SCREAMING_SNAKE ("MONDAY"). Convert at the API boundary only. */
export function toApiDay(day: string): string {
  return DAY_TO_API[day] ?? day.toUpperCase();
}
export function fromApiDay(day: string): string {
  return DAY_FROM_API[day] ?? day;
}

interface ApiTimetableSlot {
  id: string;
  versionId: string;
  day: string;
  periodLabel: string;
  start: string;
  end: string;
  classSectionId: string;
  className: string;
  subject: string;
  subjectId: string;
  teacherId: string;
  teacherName: string;
}

function mapSlot(s: ApiTimetableSlot): WeeklyTimetableSlot & { id: string; versionId: string; subjectId: string } {
  return {
    id: s.id,
    versionId: s.versionId,
    day: fromApiDay(s.day),
    periodLabel: s.periodLabel,
    start: s.start,
    end: s.end,
    classId: s.classSectionId,
    className: s.className,
    subject: s.subject,
    subjectId: s.subjectId,
    teacherId: s.teacherId,
    teacherName: s.teacherName,
  };
}

export function useClassTimetable(classSectionId: string) {
  return useQuery({
    queryKey: ["timetable", "class", classSectionId],
    queryFn: () => apiFetch<ApiTimetableSlot[]>(`/timetable/class-sections/${classSectionId}`).then((rows) => rows.map(mapSlot)),
    enabled: !!classSectionId,
  });
}

/** Fetches every class section's weekly timetable in parallel — used to
 * render the "Class Assignments" grid, which needs one row per class. */
export function useClassSectionsTimetables(classSectionIds: string[]) {
  return useQueries({
    queries: classSectionIds.map((id) => ({
      queryKey: ["timetable", "class", id],
      queryFn: () => apiFetch<ApiTimetableSlot[]>(`/timetable/class-sections/${id}`).then((rows) => rows.map(mapSlot)),
    })),
  });
}

export function useTeacherTimetable(teacherId: string) {
  return useQuery({
    queryKey: ["timetable", "teacher", teacherId],
    queryFn: () => apiFetch<ApiTimetableSlot[]>(`/timetable/teachers/${teacherId}`).then((rows) => rows.map(mapSlot)),
    enabled: !!teacherId,
  });
}

export function useWorkingDays() {
  return useQuery({
    queryKey: ["working-days"],
    queryFn: () => apiFetch<{ workingDays: string[] }>("/timetable/working-days").then((r) => r.workingDays.map(fromApiDay)),
  });
}

export function useUpdateWorkingDays() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (workingDays: string[]) =>
      apiFetch<{ workingDays: string[] }>("/timetable/working-days", { method: "PUT", body: { workingDays: workingDays.map(toApiDay) } }).then((r) =>
        r.workingDays.map(fromApiDay),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["working-days"] }),
  });
}

interface ApiPeriodScheduleVersion {
  id: string;
  effectiveYear: number;
  effectiveMonth: number;
  label?: string;
  scheduleMode: "UNIFORM" | "PER_DAY";
  periods: { id: string; label: string; start: string; end: string; isBreak: boolean; dayOfWeek: string | null }[];
}

/** UI works in Title Case weekdays throughout (matching every other day
 * field in this module); the backend's day scope is SCREAMING_SNAKE or
 * null. Convert at this API boundary only, same pattern as mapSlot. */
function mapVersion(v: ApiPeriodScheduleVersion) {
  return {
    ...v,
    periods: v.periods.map((p) => ({ ...p, dayOfWeek: p.dayOfWeek ? fromApiDay(p.dayOfWeek) : null })),
  };
}

export function usePeriodScheduleVersions() {
  return useQuery({
    queryKey: ["period-schedule-versions"],
    queryFn: () => apiFetch<ApiPeriodScheduleVersion[]>("/timetable/period-schedule-versions").then((rows) => rows.map(mapVersion)),
  });
}

export function useCreatePeriodScheduleVersion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      effectiveYear: number;
      effectiveMonth: number;
      label?: string;
      periods: { label: string; startTime: string; endTime: string; isBreak?: boolean; dayOfWeek?: string }[];
    }) =>
      apiFetch<ApiPeriodScheduleVersion>("/timetable/period-schedule-versions", {
        method: "POST",
        body: { ...input, periods: input.periods.map((p) => ({ ...p, dayOfWeek: p.dayOfWeek ? toApiDay(p.dayOfWeek) : undefined })) },
      }).then(mapVersion),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["period-schedule-versions"] }),
  });
}

export function useAssignSlot() {
  const queryClient = useQueryClient();
  return useMutation({
    // dayOfWeek is accepted in the UI's Title Case ("Monday") and converted
    // to the backend's DAY_ENUM here, matching useUpdateWorkingDays.
    mutationFn: (input: { versionId: string; periodSlotDefId: string; dayOfWeek: string; classSectionId: string; subjectId: string; teacherId: string }) =>
      apiFetch<ApiTimetableSlot>("/timetable/slots", { method: "POST", body: { ...input, dayOfWeek: toApiDay(input.dayOfWeek) } }).then(mapSlot),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["timetable"] }),
  });
}

export function useDeleteSlot() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/timetable/slots/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["timetable"] }),
  });
}
