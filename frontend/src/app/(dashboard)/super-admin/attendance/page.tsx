"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { PillTabs } from "@/components/ui/pill-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/form";
import { Calendar } from "@/components/ui/calendar";
import { ProgressBar } from "@/components/ui/progress-ring";
import { Avatar } from "@/components/ui/avatar";
import {
  AttendanceStatusButtons,
  attendanceStatusToneClasses,
  type AttendanceStatus,
  toApiStatus,
  fromApiStatus,
} from "@/components/features/attendance-status-buttons";
import { useToast, Toast } from "@/components/ui/toast";
import { useClassSections } from "@/lib/api/classSections";
import { useTeachers } from "@/lib/api/teachers";
import { useDashboardOverview } from "@/lib/api/dashboard";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useTeacherAttendanceForDate, useMarkTeacherAttendance, type ApiStudentAttendanceRow } from "@/lib/api/attendance";
import { useHolidays } from "@/lib/api/holidays";
import { useWorkingDays } from "@/lib/api/timetable";
import { useActiveCampusFilter } from "@/lib/session";
import { classLabel } from "@/lib/class-label";
import { usePersistentViewMode } from "@/lib/view-mode";

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The full-width row/box view switcher shared by both views — the
 * Classes page's grid/rows toggle pattern, stretched edge to edge and
 * sitting under the stat cards. Rendered on both sides of the page so
 * the switcher looks identical whether Students or Staff is active. */
function AttendanceViewToggle({ view, setView }: { view: string; setView: (v: string) => void }) {
  const base = "flex flex-1 items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold";
  return (
    <div className="mt-5 flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Attendance view mode">
      <button
        type="button"
        onClick={() => setView("students")}
        aria-pressed={view === "students"}
        className={`${base} ${view === "students" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"}`}
      >
        <Icon name="users" size={15} />
        Students
      </button>
      <button
        type="button"
        onClick={() => setView("teachers")}
        aria-pressed={view === "teachers"}
        className={`${base} border-l border-border ${view === "teachers" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"}`}
      >
        <Icon name="user-check" size={15} />
        Staff
      </button>
    </div>
  );
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function weekdayName(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return WEEKDAY_NAMES[new Date(y, m - 1, d).getDay()];
}

function formatLongDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

export default function AttendanceOverviewPage() {
  const [view, setView] = useState("students");
  // Classes as boxes (rich cards) or rows (one compact line per class with
  // a direct Manage Attendance action) — rows make marking attendance
  // faster to scan when you just need to jump into a class.
  // Persisted — a refresh keeps whichever view (boxes/rows) was last used.
  const [classView, setClassView] = usePersistentViewMode("attendance");
  const [teacherSearch, setTeacherSearch] = useState("");
  const { toast, showToast, dismiss } = useToast();
  const date = todayIso();
  const campusId = useActiveCampusFilter();

  const { data: classSections = [] } = useClassSections({ campusId });
  const { data: overview } = useDashboardOverview(campusId);

  const classAttendanceQueries = useQueries({
    queries: classSections.map((section) => ({
      queryKey: ["attendance", "class", section.id, date],
      queryFn: () => apiFetch<ApiStudentAttendanceRow[]>("/attendance/students", { query: { classSectionId: section.id, date, pageSize: 100 } }),
    })),
  });

  const totalEnrolled = classSections.reduce((sum, s) => sum + s.studentsEnrolled, 0);
  const studentAttendanceRate = overview?.attendance.studentAttendanceRate ?? 0;
  const presentToday = classAttendanceQueries.reduce((sum, q) => sum + (q.data?.filter((r) => r.status === "PRESENT").length ?? 0), 0);
  const markedToday = classAttendanceQueries.reduce((sum, q) => sum + (q.data?.length ?? 0), 0);

  return (
    <div>
      <PageHeader
        title="Attendance Overview"
        description="Select a class or branch to review or mark daily attendance."
      />

      {view === "students" ? (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total Enrolled" value={totalEnrolled.toLocaleString()} icon="users" />
            <StatCard label="Present Today" value={presentToday.toLocaleString()} icon="check-circle" iconTone="good" />
            <StatCard label="Marked Today" value={`${markedToday} / ${totalEnrolled}`} icon="list-checks" />
            <StatCard label="Attendance Rate" value={`${studentAttendanceRate}%`} icon="trend-up" iconTone="good" />
          </div>

          {/* View switcher — full-width row/box toggle (the Classes page's
           * grid/rows pattern), sitting under the stat cards so the tabs
           * don't crowd the page header. */}
          <AttendanceViewToggle view={view} setView={setView} />

          <div className="mt-5 flex items-center justify-between">
            <p className="text-sm font-semibold text-navy-900">
              Classes <span className="ml-1 text-xs font-normal text-muted">({classSections.length})</span>
            </p>
            {/* Row/box switcher — rows put every class on one line with its
             * Manage Attendance button right there, so marking is quicker. */}
            <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Class list view mode">
              <button
                type="button"
                onClick={() => setClassView("grid")}
                aria-label="Show classes as boxes"
                aria-pressed={classView === "grid"}
                className={`px-2.5 py-2 ${classView === "grid" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"}`}
              >
                <Icon name="grid" size={15} />
              </button>
              <button
                type="button"
                onClick={() => setClassView("rows")}
                aria-label="Show classes as rows"
                aria-pressed={classView === "rows"}
                className={`border-l border-border px-2.5 py-2 ${classView === "rows" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"}`}
              >
                <Icon name="list-checks" size={15} />
              </button>
            </div>
          </div>

          {classView === "rows" && (
            <Card className="mt-4 overflow-hidden">
              {classSections.map((section, index) => {
                const rows = classAttendanceQueries[index]?.data ?? [];
                const present = rows.filter((r) => r.status === "PRESENT").length;
                const rate = rows.length > 0 ? Math.round((present / rows.length) * 100) : null;
                const critical = rate !== null && rate < 85;
                return (
                  <div key={section.id} className="flex flex-wrap items-center gap-4 border-b border-border px-5 py-4 last:border-0">
                    <div className="min-w-[180px] flex-1">
                      <p className="font-bold text-navy-900">{classLabel(section.grade, section.section)}</p>
                      <p className="flex items-center gap-1 text-xs text-muted">
                        <Icon name="user-check" size={11} />
                        {section.teacherName}
                      </p>
                    </div>
                    {/* Room shown only when assigned — no "Room N/A" clutter. */}
                    {section.room ? <Badge tone="neutral">Room {section.room}</Badge> : null}
                    <p className="text-sm text-muted">
                      Students <span className="font-semibold text-navy-900">{present} / {section.studentsEnrolled}</span>
                    </p>
                    <span className={`min-w-[64px] text-right text-lg font-bold ${critical ? "text-critical" : "text-brand-600"}`}>
                      {rate === null ? <span className="text-sm font-normal text-muted">Not marked</span> : `${rate}%`}
                    </span>
                    <Link href={`/super-admin/attendance/mark/${section.id}`}>
                      <Button size="sm" variant="dark">
                        <Icon name="list-checks" size={13} />
                        Manage Attendance
                      </Button>
                    </Link>
                  </div>
                );
              })}
              {classSections.length === 0 && <p className="px-6 py-10 text-center text-sm text-muted">No classes found.</p>}
            </Card>
          )}

          <div className={classView === "grid" ? "mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3" : "hidden"}>
            {classSections.map((section, index) => {
              const rows = classAttendanceQueries[index]?.data ?? [];
              const present = rows.filter((r) => r.status === "PRESENT").length;
              const rate = rows.length > 0 ? Math.round((present / rows.length) * 100) : null;
              const critical = rate !== null && rate < 85;
              return (
                <Card key={section.id} className={critical ? "border-critical/50 p-5" : "p-5"}>
                  <div className="flex items-center justify-between">
                    <p className="text-lg font-bold text-navy-900">{section.grade}</p>
                    {section.room ? <Badge tone="neutral">Room {section.room}</Badge> : null}
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                    <Icon name="user-check" size={14} />
                    {section.teacherName}
                  </p>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className="text-xs text-muted">Today&rsquo;s Rate</p>
                      <p className={`text-2xl font-bold ${critical ? "text-critical" : "text-brand-600"}`}>{rate === null ? "Not marked" : `${rate}%`}</p>
                    </div>
                    <p className="text-sm text-muted">
                      Students <span className="font-semibold text-navy-900">{present} / {section.studentsEnrolled}</span>
                    </p>
                  </div>
                  <div className="mt-3">
                    <ProgressBar segments={[{ value: rate ?? 0, color: critical ? "var(--color-critical)" : "var(--color-brand-500)" }, { value: 100 - (rate ?? 0), color: "#e3e7f0" }]} />
                  </div>
                  <Link href={`/super-admin/attendance/mark/${section.id}`} className="mt-5 block">
                    <Button className="w-full" variant="dark">
                      <Icon name="list-checks" size={15} />
                      Manage Attendance
                    </Button>
                  </Link>
                </Card>
              );
            })}
          </div>
        </>
      ) : (
        <TeachersAttendancePanel
          teacherSearch={teacherSearch}
          setTeacherSearch={setTeacherSearch}
          showToast={showToast}
          view={view}
          setView={setView}
        />
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}

function TeachersAttendancePanel({
  teacherSearch,
  setTeacherSearch,
  showToast,
  view,
  setView,
}: {
  teacherSearch: string;
  setTeacherSearch: (v: string) => void;
  showToast: (title: string, description?: string, tone?: "good" | "critical") => void;
  view: string;
  setView: (v: string) => void;
}) {
  const campusId = useActiveCampusFilter();
  const { data: teachers = [] } = useTeachers({ campusId });
  const [date, setDate] = useState(todayIso());
  const { data: existingMarks = [] } = useTeacherAttendanceForDate(date, campusId);
  const markTeacherAttendance = useMarkTeacherAttendance();
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  // Same pattern as the student roster's mark page: a teacher whose
  // attendance is already recorded defaults to a single read-only status
  // pill rather than the full 4-button picker — an explicit "Edit" click
  // swaps that one row back to the picker to correct it.
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const [statusFilter, setStatusFilter] = useState("All");
  const { data: holidays = [] } = useHolidays();
  const { data: workingDays } = useWorkingDays();

  // Switching dates must never carry an unsaved edit (or an open "Edit"
  // toggle) from one day onto another — both are keyed by teacherId only,
  // not by date, so they'd otherwise silently apply to whichever teacher
  // happens to have the same id's row on the newly selected day.
  // Render-time reset (React's "adjust state when a prop changes" pattern)
  // instead of an effect, so the stale edit never paints once.
  const [resetDate, setResetDate] = useState(date);
  if (resetDate !== date) {
    setResetDate(date);
    setMarks({});
    setEditing({});
  }

  const checkDateBlocked = (iso: string): { blocked: boolean; reason?: string } => {
    if (iso > todayIso()) return { blocked: true, reason: "Attendance cannot be marked for a future date" };
    const holidayOnDay = holidays.find((h) => h.date === iso);
    if (holidayOnDay) return { blocked: true, reason: `Holiday — ${holidayOnDay.name}` };
    const dayName = weekdayName(iso);
    if (workingDays && !workingDays.includes(dayName)) return { blocked: true, reason: `${dayName} is not a working day` };
    return { blocked: false };
  };
  const dateBlocked = checkDateBlocked(date);

  const effectiveMarks: Record<string, AttendanceStatus> = {
    ...Object.fromEntries(existingMarks.map((m) => [m.teacherId, fromApiStatus(m.status)])),
    ...marks,
  };

  const filteredTeachers = teachers.filter((t) => {
    if (!t.name.toLowerCase().includes(teacherSearch.toLowerCase())) return false;
    if (statusFilter !== "All" && (effectiveMarks[t.id] ?? "Present") !== statusFilter) return false;
    return true;
  });
  const counts = teachers.reduce(
    (acc, t) => {
      const status = effectiveMarks[t.id];
      if (status === "Present") acc.present += 1;
      else if (status === "Leave") acc.leave += 1;
      else if (status === "Absent") acc.absent += 1;
      return acc;
    },
    { present: 0, leave: 0, absent: 0 },
  );

  const handleSave = async () => {
    if (dateBlocked.blocked) return;
    try {
      await markTeacherAttendance.mutateAsync({
        date,
        marks: teachers.map((t) => ({ teacherId: t.id, status: toApiStatus(effectiveMarks[t.id] ?? "Present") })),
      });
      showToast("Attendance saved", `Teacher attendance records updated for ${date}.`);
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Teachers" value={teachers.length.toString()} icon="users" />
        <StatCard label="Present" value={counts.present.toString()} icon="check-circle" iconTone="good" />
        <StatCard label="On Leave" value={counts.leave.toString()} icon="calendar-check" iconTone="info" />
        <StatCard label="Absent" value={counts.absent.toString()} icon="alert-triangle" iconTone="critical" />
      </div>

      {/* Same full-width view toggle as the Students view — Staff on the
       * right, so the switcher looks identical from both sides of the
       * page. */}
      <AttendanceViewToggle view={view} setView={setView} />

      <div className="mt-5 grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Calendar value={date} onChange={setDate} disabledDates={checkDateBlocked} />
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Selected Date</p>
            <p className="mt-1 text-base font-bold text-navy-900">{formatLongDate(date)}</p>
            <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
              <span className="text-sm text-muted">Present</span>
              <span className="text-lg font-bold text-navy-900">
                {counts.present} / {teachers.length}
              </span>
            </div>
          </Card>
        </div>

        <Card>
          <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
            <Input icon="search" placeholder="Search teacher by name or ID..." value={teacherSearch} onChange={(e) => setTeacherSearch(e.target.value)} className="sm:max-w-xs" />
            <p className="flex items-center gap-2 text-sm font-medium text-navy-900">
              <Icon name="calendar-check" size={16} className="text-brand-600" />
              {date}
            </p>
          </div>

          <div className="border-b border-border p-4">
            <PillTabs
              options={[
                { label: "All", value: "All" },
                { label: "Present", value: "Present" },
                { label: "Absent", value: "Absent" },
                { label: "Late", value: "Late" },
                { label: "Leave", value: "Leave" },
              ]}
              value={statusFilter}
              onChange={setStatusFilter}
            />
          </div>

          {dateBlocked.blocked ? (
            <div className="px-6 py-14 text-center">
              <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-critical-bg text-critical">
                <Icon name="calendar-check" size={22} />
              </span>
              <p className="text-sm font-bold text-navy-900">Attendance can&rsquo;t be marked for this date</p>
              <p className="mt-1 text-sm text-muted">{dateBlocked.reason}.</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              <div className="hidden bg-navy-900 px-6 py-3 text-xs font-semibold uppercase tracking-wide text-white/90 md:grid md:grid-cols-[1fr_1.4fr_2fr]">
                <span>Teacher</span>
                <span>Department</span>
                <span>Status</span>
              </div>
              {filteredTeachers.map((teacher) => {
                const alreadyMarked = existingMarks.some((m) => m.teacherId === teacher.id);
                const status = effectiveMarks[teacher.id] ?? "Present";
                const showPicker = !alreadyMarked || editing[teacher.id];
                return (
                  <div key={teacher.id} className="grid gap-3 px-6 py-4 md:grid-cols-[1fr_1.4fr_2fr] md:items-center">
                    <span className="flex items-center gap-3">
                      <Avatar seed={teacher.photoSeed} size={32} />
                      <span>
                        <span className="block text-sm font-semibold text-navy-900">{teacher.name}</span>
                        <span className="block text-xs text-muted">{teacher.employeeId}</span>
                      </span>
                    </span>
                    <span className="text-sm text-muted">{teacher.department}</span>
                    {showPicker ? (
                      <AttendanceStatusButtons value={status} onChange={(s) => setMarks((prev) => ({ ...prev, [teacher.id]: s }))} />
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <span className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${attendanceStatusToneClasses[status]}`}>{status}</span>
                        <button
                          type="button"
                          onClick={() => setEditing((prev) => ({ ...prev, [teacher.id]: true }))}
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
            <p className="text-sm text-muted">Showing {filteredTeachers.length} of {teachers.length} teachers</p>
            <Button onClick={handleSave} disabled={markTeacherAttendance.isPending || dateBlocked.blocked}>
              <Icon name="save" size={15} />
              {markTeacherAttendance.isPending ? "Saving..." : "Save Attendance Records"}
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
