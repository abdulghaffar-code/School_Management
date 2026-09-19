"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Avatar } from "@/components/ui/avatar";
import { Calendar } from "@/components/ui/calendar";
import { EmptyState } from "@/components/ui/empty-state";
import {
  AttendanceStatusButtons,
  attendanceStatusToneClasses,
  type AttendanceStatus,
  toApiStatus,
  fromApiStatus,
} from "@/components/features/attendance-status-buttons";
import { useToast, Toast } from "@/components/ui/toast";
import { useClassSection } from "@/lib/api/classSections";
import { useStudents } from "@/lib/api/students";
import { useClassAttendance, useClassAttendanceRange, useMarkStudentAttendance } from "@/lib/api/attendance";
import { classLabel } from "@/lib/class-label";
import { useHolidays } from "@/lib/api/holidays";
import { useWorkingDays } from "@/lib/api/timetable";
import { ApiError } from "@/lib/api-client";

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatLongDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

function weekdayName(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return WEEKDAY_NAMES[new Date(y, m - 1, d).getDay()];
}

export default function ManageAttendancePage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = use(params);
  const { data: section, isLoading: sectionLoading } = useClassSection(classId);
  const { data: students = [], isLoading: rosterLoading } = useStudents({ classSectionId: classId });
  const [date, setDate] = useState(todayIso());
  const { data: existing = [], isFetching: marksLoading } = useClassAttendance(classId, date);
  const markAttendance = useMarkStudentAttendance();
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  // Only students who had already JOINED by the selected date appear in the
  // roster — someone who joined 10 July must never show up (or get seeded
  // "Present") when marking 9 July. Legacy rows without a date always show.
  const roster = useMemo(
    () => students.filter((s) => !s.enrollmentDate || s.enrollmentDate.slice(0, 10) <= date),
    [students, date],
  );
  // Rows for a student whose attendance is already recorded default to a
  // single read-only status pill (see below) rather than the full 4-button
  // picker — only a student explicitly flipped into "editing" here shows
  // the picker again, so correcting a past date is still possible.
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const { toast, showToast, dismiss } = useToast();
  const { data: holidays = [] } = useHolidays();
  const { data: workingDays } = useWorkingDays();

  // Which month the calendar is showing — its records and holidays are
  // fetched lazily so browsing back months tints only that month's days.
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), monthIndex0: d.getMonth() };
  });
  const rangeFrom = `${visibleMonth.year}-${String(visibleMonth.monthIndex0 + 1).padStart(2, "0")}-01`;
  const rangeTo = `${visibleMonth.year}-${String(visibleMonth.monthIndex0 + 1).padStart(2, "0")}-31`;
  const { data: monthRecords = [] } = useClassAttendanceRange(classId, rangeFrom, rangeTo);
  // Day -> has records. Any record on that date (any student) means the
  // day was processed, so the calendar tints it green.
  const recordedDays = useMemo(() => {
    const set = new Set<string>();
    for (const row of monthRecords) set.add(row.date.slice(0, 10));
    return set;
  }, [monthRecords]);
  const holidayDates = useMemo(() => new Set(holidays.map((h) => h.date)), [holidays]);

  const checkDateBlocked = (iso: string): { blocked: boolean; reason?: string } => {
    if (iso > todayIso()) return { blocked: true, reason: "Attendance cannot be marked for a future date" };
    const holiday = holidays.find((h) => h.date === iso);
    if (holiday) return { blocked: true, reason: `Holiday — ${holiday.name}` };
    const weekday = weekdayName(iso);
    if (workingDays && !workingDays.includes(weekday)) return { blocked: true, reason: `${weekday} is not a working day` };
    return { blocked: false };
  };

  const dateBlocked = checkDateBlocked(date);

  // Re-seed local marks from whatever's already recorded every time the
  // selected date changes, so switching dates never carries yesterday's
  // edits onto a different day. Depends on a content signature, not the
  // `existing` array reference itself — the array's reference can change
  // across renders (e.g. its default `[]` fallback while loading) even
  // when its contents haven't, which would otherwise re-run this effect
  // and re-trigger a render on every pass.
  const existingSignature = existing.map((row) => `${row.studentId}:${row.status}`).join(",");
  // Re-seed local marks from whatever's already recorded whenever the
  // selected date (or the recorded data behind it) changes — as a
  // render-time reset (React's "adjust state when a prop changes"
  // pattern) rather than an effect, so the stale marks never paint once.
  const [resetKey, setResetKey] = useState(`${date}|${existingSignature}`);
  if (resetKey !== `${date}|${existingSignature}`) {
    setResetKey(`${date}|${existingSignature}`);
    setMarks(Object.fromEntries(existing.map((row) => [row.studentId, fromApiStatus(row.status)])));
    setEditing({});
  }

  const setMark = (studentId: string, status: AttendanceStatus) => setMarks((prev) => ({ ...prev, [studentId]: status }));

  // Bulk seeding: on a normal day nearly everyone is present, so start
  // every UNMARKED student at "Present" (or "Absent") and flip only the
  // exceptions. Students already recorded for this date (from an earlier
  // save — e.g. before new students joined) keep their saved status here:
  // "All Present" must never silently rewrite yesterday's recorded
  // Leave/Absent rows just because the class roster has grown. Correcting
  // an individual row stays available through its Edit button.
  const markAll = (status: AttendanceStatus) =>
    setMarks((prev) => {
      const next = { ...prev };
      for (const student of roster) {
        if (existing.some((row) => row.studentId === student.id)) continue;
        next[student.id] = status;
      }
      return next;
    });

  const presentCount = roster.filter((s) => (marks[s.id] ?? "Present") === "Present").length;

  const handleSave = async () => {
    if (roster.length === 0 || dateBlocked.blocked) return;
    try {
      await markAttendance.mutateAsync({
        classSectionId: classId,
        date,
        marks: roster.map((student) => ({ studentId: student.id, status: toApiStatus(marks[student.id] ?? "Present") })),
      });
      const newCount = roster.filter((s) => !existing.some((row) => row.studentId === s.id)).length;
      showToast(
        "Attendance saved",
        existing.length > 0
          ? `${newCount} new student${newCount === 1 ? "" : "s"} marked for ${formatLongDate(date)} — previously recorded students were kept unchanged.`
          : `Attendance recorded for ${formatLongDate(date)}.`,
      );
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  if (sectionLoading) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading class...</p>;
  }

  if (!section) {
    return (
      <div>
        <PageHeader title="Class not found" description="This class section does not exist or may have been archived." />
        <EmptyState
          icon="calendar-check"
          title="No matching class"
          description="Return to the attendance overview and select a valid class."
          action={
            <Link href="/super-admin/attendance">
              <Button>Back to Attendance Overview</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        breadcrumb={
          <span className="flex items-center gap-1.5">
            <Link href="/super-admin/attendance" className="hover:text-brand-600">
              Attendance
            </Link>
            <Icon name="chevron-right" size={13} />
            <span className="font-semibold text-navy-900">
              {classLabel(section.grade, section.section)}
            </span>
          </span>
        }
        title={`Mark Attendance — ${classLabel(section.grade, section.section)}`}
        description="Pick any date — this year or a past one — to record or correct that day's attendance for this class."
        showBack
      />

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Calendar
            value={date}
            onChange={setDate}
            disabledDates={checkDateBlocked}
            markedDates={Object.fromEntries([...recordedDays].map((iso) => [Number(iso.slice(8, 10)), "var(--color-good)"]))}
            holidayDates={holidayDates}
            nonWorkingWeekdays={workingDays ? [0, 1, 2, 3, 4, 5, 6].filter((d) => !workingDays.includes(WEEKDAY_NAMES[d])) : [6]}
            onVisibleMonthChange={(year, monthIndex0) => setVisibleMonth({ year, monthIndex0 })}
          />
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Selected Date</p>
            <p className="mt-1 text-base font-bold text-navy-900">{formatLongDate(date)}</p>
            <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
              <span className="text-sm text-muted">Present</span>
              <span className="text-lg font-bold text-navy-900">
                {presentCount} / {roster.length}
              </span>
            </div>
          </Card>
        </div>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
            <p className="text-sm font-bold text-navy-900">
              {section.grade}, Section {section.section} Roster
            </p>
            <div className="flex items-center gap-3">
              {/* Bulk seed buttons — mark everyone, then flip the few
               * exceptions instead of tapping 30 rows one by one. */}
              <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Set everyone's attendance">
                <button
                  type="button"
                  onClick={() => markAll("Present")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-good transition-colors hover:bg-good-bg"
                >
                  <Icon name="check-circle" size={13} />
                  All Present
                </button>
                <button
                  type="button"
                  onClick={() => markAll("Absent")}
                  className="inline-flex items-center gap-1.5 border-l border-border px-3 py-1.5 text-xs font-semibold text-critical transition-colors hover:bg-critical-bg"
                >
                  <Icon name="close" size={13} />
                  All Absent
                </button>
              </div>
              <span className="text-xs text-muted">{roster.length} students</span>
            </div>
          </div>

          {dateBlocked.blocked ? (
            <div className="px-6 py-14 text-center">
              <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-critical-bg text-critical">
                <Icon name="calendar-check" size={22} />
              </span>
              <p className="text-sm font-bold text-navy-900">Attendance can&rsquo;t be marked for this date</p>
              <p className="mt-1 text-sm text-muted">{dateBlocked.reason}.</p>
            </div>
          ) : rosterLoading || marksLoading ? (
            <p className="px-6 py-14 text-center text-sm text-muted">Loading roster...</p>
          ) : roster.length === 0 ? (
            <p className="px-6 py-14 text-center text-sm text-muted">
              {students.length > 0
                ? "No students had joined by this date — the roster only shows students from their joining date onward."
                : "No students enrolled in this class yet."}
            </p>
          ) : (
            <div className="divide-y divide-border">
              {roster.map((student) => {
                const alreadyMarked = existing.some((row) => row.studentId === student.id);
                const status = marks[student.id] ?? "Present";
                const showPicker = !alreadyMarked || editing[student.id];
                return (
                  <div key={student.id} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <Link href={`/super-admin/students/${student.id}`} className="flex items-center gap-3 hover:text-brand-600">
                      <Avatar seed={student.photoSeed} size={34} />
                      <span>
                        <span className="block text-sm font-semibold text-navy-900">{student.name}</span>
                        <span className="block text-xs text-muted">{student.rollNo}</span>
                      </span>
                    </Link>
                    {showPicker ? (
                      <AttendanceStatusButtons value={status} onChange={(s) => setMark(student.id, s)} />
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <span className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${attendanceStatusToneClasses[status]}`}>{status}</span>
                        <button
                          type="button"
                          onClick={() => setEditing((prev) => ({ ...prev, [student.id]: true }))}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand-600"
                        >
                          <Icon name="pencil" size={12} />
                          Edit
                        </button>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-border px-6 py-5">
            <p className="text-sm text-muted">Recording attendance for {formatLongDate(date)}</p>
            <Button onClick={handleSave} disabled={markAttendance.isPending || roster.length === 0 || dateBlocked.blocked}>
              <Icon name="save" size={15} />
              {markAttendance.isPending ? "Saving..." : "Save Attendance Records"}
            </Button>
          </div>
        </Card>
      </div>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
