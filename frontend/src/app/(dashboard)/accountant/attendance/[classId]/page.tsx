"use client";

import { use, useEffect, useState } from "react";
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
import { useClassAttendance, useMarkStudentAttendance } from "@/lib/api/attendance";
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

export default function AccountantManageAttendancePage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = use(params);
  const { data: section, isLoading: sectionLoading } = useClassSection(classId);
  const { data: roster = [], isLoading: rosterLoading } = useStudents({ classSectionId: classId });
  const [date, setDate] = useState(todayIso());
  const { data: existing = [], isFetching: marksLoading } = useClassAttendance(classId, date);
  const markAttendance = useMarkStudentAttendance();
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  // Rows for a student whose attendance is already recorded default to a
  // single read-only status pill rather than the full 4-button picker —
  // only a student explicitly flipped into "editing" here shows the picker
  // again, so correcting today is still possible.
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const { toast, showToast, dismiss } = useToast();
  const { data: holidays = [] } = useHolidays();
  const { data: workingDays } = useWorkingDays();

  const checkDateBlocked = (iso: string): { blocked: boolean; reason?: string } => {
    if (iso > todayIso()) return { blocked: true, reason: "Attendance cannot be marked for a future date" };
    const holiday = holidays.find((h) => h.date === iso);
    if (holiday) return { blocked: true, reason: `Holiday — ${holiday.name}` };
    const weekday = weekdayName(iso);
    if (workingDays && !workingDays.includes(weekday)) return { blocked: true, reason: `${weekday} is not a working day` };
    return { blocked: false };
  };

  const dateBlocked = checkDateBlocked(date);
  // Mirrors attendance.service.js's assertAttendanceEditAllowed: only a
  // Super Admin can edit a past date's attendance, so any earlier date is
  // view-only here and the UI never lets an accountant fill in changes
  // only to have Save fail with the same rule server-side.
  const pastDateReadOnly = date < todayIso();

  const existingSignature = existing.map((row) => `${row.studentId}:${row.status}`).join(",");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMarks(Object.fromEntries(existing.map((row) => [row.studentId, fromApiStatus(row.status)])));
    setEditing({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, existingSignature]);

  const setMark = (studentId: string, status: AttendanceStatus) => setMarks((prev) => ({ ...prev, [studentId]: status }));

  const presentCount = roster.filter((s) => (marks[s.id] ?? "Present") === "Present").length;

  const handleSave = async () => {
    if (roster.length === 0 || dateBlocked.blocked || pastDateReadOnly) return;
    try {
      await markAttendance.mutateAsync({
        classSectionId: classId,
        date,
        marks: roster.map((student) => ({ studentId: student.id, status: toApiStatus(marks[student.id] ?? "Present") })),
      });
      showToast("Attendance saved", `Attendance recorded for ${formatLongDate(date)}.`);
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
            <Link href="/accountant/attendance">
              <Button>Back to Attendance</Button>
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
            <Link href="/accountant/attendance" className="hover:text-brand-600">
              Attendance
            </Link>
            <Icon name="chevron-right" size={13} />
            <span className="font-semibold text-navy-900">
              {classLabel(section.grade, section.section)}
            </span>
          </span>
        }
        title={`Mark Attendance — ${classLabel(section.grade, section.section)}`}
        description="Today is freely editable. Pick a past date to review it — only a Super Admin can change it."
        showBack
      />

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Calendar value={date} onChange={setDate} disabledDates={checkDateBlocked} />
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
          <div className="flex items-center justify-between border-b border-border px-6 py-4">
            <p className="text-sm font-bold text-navy-900">
              {section.grade}, Section {section.section} Roster
            </p>
            <span className="text-xs text-muted">{roster.length} students</span>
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
            <p className="px-6 py-14 text-center text-sm text-muted">No students enrolled in this class yet.</p>
          ) : (
            <>
              {pastDateReadOnly && (
                <div className="flex items-start gap-2 border-b border-border bg-slate-50 px-6 py-3 text-sm text-muted">
                  <Icon name="info" size={15} className="mt-0.5 shrink-0" />
                  <p>Only a Super Admin can edit a past date&rsquo;s attendance. You&rsquo;re viewing {formatLongDate(date)} read-only.</p>
                </div>
              )}
              <div className="divide-y divide-border">
                {roster.map((student) => {
                  const alreadyMarked = existing.some((row) => row.studentId === student.id);
                  const status = marks[student.id] ?? "Present";
                  const showPicker = !alreadyMarked || editing[student.id];
                  return (
                    <div key={student.id} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <span className="flex items-center gap-3">
                        <Avatar seed={student.photoSeed} size={34} />
                        <span>
                          <span className="block text-sm font-semibold text-navy-900">{student.name}</span>
                          <span className="block text-xs text-muted">{student.rollNo}</span>
                        </span>
                      </span>
                      {pastDateReadOnly ? (
                        <AttendanceStatusButtons value={status} onChange={() => {}} disabled />
                      ) : showPicker ? (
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
            </>
          )}

          <div className="flex items-center justify-between border-t border-border px-6 py-5">
            <p className="text-sm text-muted">
              {pastDateReadOnly ? `Read-only — ${formatLongDate(date)}` : `Recording attendance for ${formatLongDate(date)}`}
            </p>
            <Button onClick={handleSave} disabled={markAttendance.isPending || roster.length === 0 || dateBlocked.blocked || pastDateReadOnly}>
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