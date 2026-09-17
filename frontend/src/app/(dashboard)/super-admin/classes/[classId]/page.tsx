"use client";

import { Suspense, use, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { Card } from "@/components/ui/card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Toggle } from "@/components/ui/form";
import { Avatar } from "@/components/ui/avatar";
import { Icon, type IconName } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { AddStudentModal } from "@/components/features/add-student-modal";
import { useClassSection, useArchiveClassSection, useDeleteClassSection } from "@/lib/api/classSections";
import { useStudents, useArchiveStudent } from "@/lib/api/students";
import { useAccess, can } from "@/lib/access";
import { useCampuses } from "@/lib/api/campuses";
import { useGrades } from "@/lib/api/grades";
import { useClassTimetable } from "@/lib/api/timetable";
import { useToast, Toast } from "@/components/ui/toast";
import { useSession } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import { ALL_WEEKDAYS, timeToMinutes } from "@/lib/period-schedule";
import { SUBJECT_ICON_TINTS } from "@/lib/subject-icons";
import { classLabel } from "@/lib/class-label";
import { usePersistentViewMode } from "@/lib/view-mode";
import type { ClassSection, Student } from "@/lib/types";

function RosterRow({
  student,
  spotlight,
  canDelete,
  onSuspend,
}: {
  student: Student;
  spotlight: boolean;
  canDelete: boolean;
  onSuspend: (student: Student) => void;
}) {
  const [highlighted, setHighlighted] = useState(spotlight);
  const rowRef = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    if (!spotlight) return;
    rowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    const timer = window.setTimeout(() => setHighlighted(false), 2500);
    return () => window.clearTimeout(timer);
  }, [spotlight]);

  return (
    <Tr ref={rowRef} className={`transition-colors duration-1000 ${highlighted ? "bg-brand-50" : ""}`}>
      <Td className="font-medium">{student.rollNo}</Td>
      <Td>
        <Link href={`/super-admin/students/${student.id}`} className="flex items-center gap-3 hover:text-brand-600">
          <Avatar seed={student.photoSeed} size={32} />
          <span className="font-semibold">{student.name}</span>
        </Link>
      </Td>
      <Td className="text-muted">{student.guardianName}</Td>
      <Td className="text-muted">{student.contact}</Td>
      <Td>
        <Badge tone={feeStatusTone(student.feeStatus)} dot>
          {student.feeStatus}
        </Badge>
      </Td>
      <Td className="text-right">
        <span className="inline-flex items-center justify-end gap-3">
          {/* Eye icon replaces the "View Details" text — one compact,
           * unambiguous affordance instead of a text link per row. */}
          <Link
            href={`/super-admin/students/${student.id}`}
            aria-label={`View ${student.name}'s details`}
            title="View Details"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-slate-500 transition-colors hover:border-brand-300 hover:text-brand-600"
          >
            <Icon name="eye" size={14} />
          </Link>
          {canDelete && (
            <Button
              variant="outline"
              size="sm"
              className="text-critical hover:bg-critical/5"
              onClick={() => onSuspend(student)}
              aria-label={`Suspend ${student.name}`}
            >
              <Icon name="lock" size={13} />
              Suspend
            </Button>
          )}
        </span>
      </Td>
    </Tr>
  );
}

/** Everything about the class itself — homeroom teacher, campus, room,
 * capacity, enrollment count, and the subjects taught (sourced from the
 * class's Grade, not the class section itself — see classSection.service.js's
 * comment: "all sections of a Grade share the same subjects"). Deliberately
 * not the ProfileHeader component used on student/teacher profiles — that
 * always renders a Contact + Edit Profile button, and neither has a real
 * action to wire up here yet, which would just add another non-functional
 * button (a pattern this app has been actively cleaning up elsewhere). */
function ClassInfoHeader({ section }: { section: ClassSection }) {
  const { data: campuses = [] } = useCampuses();
  // Grades are campus-scoped — this class's campus owns its grade config.
  const { data: grades = [] } = useGrades(section.campusId);
  const campus = campuses.find((c) => c.id === section.campusId);
  const grade = grades.find((g) => g.id === section.gradeId);
  const subjects = grade?.subjects ?? [];
  const feeStructure = grade?.feeStructure ?? [];
  const monthlyTotal = feeStructure.reduce((sum, item) => sum + item.amount, 0);

  const capacityText = section.capacity ? String(section.capacity) : "—";
  const utilization = section.capacity ? Math.min(100, Math.round((section.studentsEnrolled / section.capacity) * 100)) : null;

  // Quick facts rendered as icon chips in the header — scan-friendly
  // key stats instead of a flat label:value grid.
  const quickFacts: { icon: "user-check" | "users" | "building" | "pin" | "layers"; label: string; value: ReactNode }[] = [
    {
      icon: "user-check",
      label: "Homeroom",
      value: section.teacherId ? (
        <Link href={`/super-admin/teachers/${section.teacherId}`} className="font-semibold text-brand-600 hover:text-brand-700">
          {section.teacherName}
        </Link>
      ) : (
        <span className="font-semibold text-muted">Unassigned</span>
      ),
    },
    { icon: "users", label: "Enrolled", value: <span className="font-semibold">{section.studentsEnrolled}{section.capacity ? ` of ${section.capacity}` : ""}</span> },
    { icon: "building", label: "Campus", value: <span className="font-semibold">{campus?.name ?? "—"}</span> },
    { icon: "pin", label: "Room", value: <span className="font-semibold">{section.room ?? "—"}</span> },
    { icon: "layers", label: "Capacity", value: <span className="font-semibold">{capacityText}</span> },
  ];

  return (
    <div className="mb-5 space-y-5">
      {/* Hero header — campus banner style with the class identity and its
          headline stats, replacing the flat label grid. */}
      <Card className="overflow-hidden">
        <div className="relative flex items-center gap-4 bg-brand-50/70 px-6 py-5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-navy-900 shadow-sm">
            <Icon name="book" size={26} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="text-xl font-extrabold text-navy-900">{classLabel(section.grade, section.section)}</p>
              <Badge tone={section.status === "Active" ? "good" : "neutral"} dot>
                {section.status}
              </Badge>
            </div>
            {section.subjectFocus && <p className="mt-0.5 text-sm text-muted">{section.subjectFocus}</p>}
          </div>
          {utilization !== null && (
            <div className="hidden shrink-0 text-right sm:block">
              <p className="text-2xl font-extrabold leading-none text-navy-900">{utilization}%</p>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">seats filled</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 lg:grid-cols-5">
          {quickFacts.map((fact) => (
            <div key={fact.label} className="flex items-start gap-2.5 bg-white px-4 py-3.5">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                <Icon name={fact.icon} size={14} />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted">{fact.label}</span>
                <span className="block truncate text-sm text-navy-900">{fact.value}</span>
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* Subjects + Fee side by side on wide screens. */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="flex flex-col p-6">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Icon name="book" size={15} className="text-brand-600" />
              Subjects
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-muted">{subjects.length}</span>
            </p>
            <Link href="/super-admin/settings/subjects-fee" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
              Manage
            </Link>
          </div>
          {subjects.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
              {grade?.grade ?? "This grade"} has no subjects configured yet.
            </p>
          ) : (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {subjects.map((subject) => (
                <div key={subject.id} className="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      SUBJECT_ICON_TINTS[subject.icon] ?? "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Icon name={subject.icon as IconName} size={15} />
                  </span>
                  <span className="truncate text-sm font-medium text-navy-900">{subject.name}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex flex-col p-6">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Icon name="wallet" size={15} className="text-brand-600" />
              Fee Structure
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-muted">{feeStructure.length}</span>
            </p>
            <Link href="/super-admin/settings/subjects-fee" className="text-xs font-semibold text-brand-600 hover:text-brand-700">
              Manage
            </Link>
          </div>
          {feeStructure.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
              {grade?.grade ?? "This grade"} has no fee heads configured yet.
            </p>
          ) : (
            <>
              <div className="mt-4 flex-1 space-y-1">
                {feeStructure.map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm odd:bg-slate-50">
                    <span className="text-navy-900">{item.label}</span>
                    <span className="font-semibold tabular-nums text-navy-900">PKR {item.amount.toLocaleString()}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-navy-900 px-4 py-3">
                <span className="text-sm font-bold text-white">Monthly Total</span>
                <span className="text-base font-extrabold tabular-nums text-white">PKR {monthlyTotal.toLocaleString()}</span>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

/** This one class's weekly schedule — every day that has at least one
 * assigned period, in time order, with subject + teacher per period.
 * Sourced from timetable.service.js's getClassTimetable via
 * useClassTimetable, the same data already driving the Settings → Academic
 * Schedules "Class Assignments" grid, just scoped to a single class here. */
function ClassTimetableTab({ classId }: { classId: string }) {
  const { data: slots = [], isLoading } = useClassTimetable(classId);

  if (isLoading) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading timetable...</p>;
  }

  if (slots.length === 0) {
    return (
      <EmptyState
        icon="clock"
        title="No periods assigned yet"
        description="Configure this class's weekly schedule from Settings, Academic Schedules."
        action={
          <Link href="/super-admin/settings/period">
            <Button>
              <Icon name="settings" size={15} />
              Go to Academic Schedules
            </Button>
          </Link>
        }
      />
    );
  }

  const days = ALL_WEEKDAYS.filter((d) => slots.some((s) => s.day === d));

  return (
    <div className="space-y-4">
      {days.map((day) => {
        const daySlots = slots
          .filter((s) => s.day === day)
          .slice()
          .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
        return (
          <Card key={day} className="p-5">
            <p className="mb-3 text-sm font-bold text-navy-900">{day}</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {daySlots.map((slot) => (
                <div key={slot.id} className="rounded-lg border border-border px-3 py-2.5 text-sm">
                  <p className="flex items-center justify-between font-semibold text-navy-900">
                    {slot.periodLabel}
                    <span className="text-xs font-normal text-muted">
                      {slot.start} – {slot.end}
                    </span>
                  </p>
                  <p className="mt-1 text-navy-900">{slot.subject}</p>
                  <p className="flex items-center gap-1 text-xs text-muted">
                    <Icon name="user-check" size={11} />
                    {slot.teacherName}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/** Mobile-friendly roster card — the same data as a table row, but in a
 * box: on a phone a 6-column table forces sideways scrolling or crams
 * every student into one cramped line, while cards stack cleanly. */
function RosterCard({
  student,
  canDelete,
  onSuspend,
}: {
  student: Student;
  canDelete: boolean;
  onSuspend: (student: Student) => void;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <Link href={`/super-admin/students/${student.id}`} className="flex items-center gap-3 hover:text-brand-600">
          <Avatar seed={student.photoSeed} size={40} />
          <span>
            <span className="block font-bold text-navy-900">{student.name}</span>
            <span className="block text-xs text-muted">
              Roll {student.rollNo} · {student.guardianName}
            </span>
          </span>
        </Link>
        <Badge tone={feeStatusTone(student.feeStatus)} dot>
          {student.feeStatus}
        </Badge>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-sm text-muted">
          <Icon name="phone" size={13} className="shrink-0" />
          <span className="truncate">{student.contact || "—"}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <Link
            href={`/super-admin/students/${student.id}`}
            aria-label={`View ${student.name}'s details`}
            title="View Details"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-slate-500 transition-colors hover:border-brand-300 hover:text-brand-600"
          >
            <Icon name="eye" size={14} />
          </Link>
          {canDelete && (
            <Button variant="outline" size="sm" className="text-critical hover:bg-critical/5" onClick={() => onSuspend(student)} aria-label={`Suspend ${student.name}`}>
              <Icon name="lock" size={13} />
              Suspend
            </Button>
          )}
        </span>
      </div>
    </Card>
  );
}

function ClassRosterContent({ classId }: { classId: string }) {
  const router = useRouter();
  const { data: access } = useAccess();
  const { data: section, isLoading } = useClassSection(classId);
  const { data: rosterList = [] } = useStudents({ classSectionId: classId });
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("highlight");
  const [search, setSearch] = useState("");
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<Student | null>(null);
  const [activeTab, setActiveTab] = useState<"students" | "timetable">("students");
  // Row (table) vs boxes (cards) roster layout — same toggle as the
  // Classes directory; boxes exist so a phone screen shows each student
  // as a readable card instead of one squeezed table line.
  // Persisted — a refresh keeps whichever view (boxes/rows) was last used.
  const [rosterView, setRosterView] = usePersistentViewMode("class-roster");
  const { user } = useSession();
  const isSuperAdmin = user?.role === "super_admin";
  const archiveSection = useArchiveClassSection();
  const deleteSection = useDeleteClassSection();
  const archiveStudent = useArchiveStudent();
  const { toast, showToast, dismiss } = useToast();

  /** "Suspend" = archive with ARCHIVED status: hides the student from
   * active rosters and suspends their portal login, but nothing is erased
   * — they can be reinstated later from the Students Directory. */
  const handleSuspend = async (student: Student) => {
    try {
      await archiveStudent.mutateAsync({ id: student.id, status: "ARCHIVED" });
      showToast("Student suspended", `${student.name} has been removed from active rosters. You can reinstate them from the Students Directory.`);
    } catch (err) {
      showToast("Could not suspend this student", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  const handleToggleArchive = async () => {
    if (!section) return;
    try {
      const updated = await archiveSection.mutateAsync(section.id);
      showToast(
        updated.status === "Archived" ? "Class archived" : "Class restored",
        `${classLabel(section.grade, section.section)} is now ${updated.status.toLowerCase()}.`,
      );
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  const handleDelete = async () => {
    if (!section) return;
    try {
      await deleteSection.mutateAsync(section.id);
      showToast("Class permanently deleted", `${classLabel(section.grade, section.section)} has been removed.`);
      router.push("/super-admin/classes");
    } catch (err) {
      showToast("Could not delete this class", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  if (isLoading) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading class...</p>;
  }

  if (!section) {
    return (
      <div>
        <PageHeader title="Class not found" description="This class section does not exist or may have been archived." />
        <EmptyState
          icon="layers"
          title="No matching class"
          description="Return to the classes directory and select a valid class."
          action={
            <Link href="/super-admin/classes">
              <Button>Back to Classes Directory</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const roster = rosterList.filter((student) => {
    if (unpaidOnly && student.feeStatus === "Paid") return false;
    if (search && !student.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div>
      <PageHeader
        breadcrumb={
          <span className="flex items-center gap-1.5">
            <Link href="/super-admin/classes" className="hover:text-brand-600">
              Classes
            </Link>
            <Icon name="chevron-right" size={13} />
            <span className="font-semibold text-navy-900">{classLabel(section.grade, section.section)}</span>
          </span>
        }
        title={classLabel(section.grade, section.section)}
        description="Homeroom, subjects, schedule, and enrolled students for this class."
        showBack
        actions={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleToggleArchive} disabled={archiveSection.isPending}>
              <Icon name={section.status === "Archived" ? "refresh" : "trash"} size={14} />
              {section.status === "Archived" ? "Restore Class" : "Archive Class"}
            </Button>
            {isSuperAdmin && (
              <Button variant="outline" size="sm" className="text-critical hover:bg-critical/5" onClick={() => setDeleteConfirmOpen(true)}>
                <Icon name="trash" size={14} />
                Delete Permanently
              </Button>
            )}
          </div>
        }
      />

      <ClassInfoHeader section={section} />

      {/* Students/Timetable switcher — full-width segmented row (responsive,
       * the Classes page's toggle pattern) instead of a small boxed pill
       * card, so it spans the whole content column. */}
      <div className="mt-5 flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Class detail sections">
        <button
          type="button"
          onClick={() => setActiveTab("students")}
          aria-pressed={activeTab === "students"}
          className={`flex flex-1 items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold ${
            activeTab === "students" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"
          }`}
        >
          <Icon name="users" size={15} />
          Students
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("timetable")}
          aria-pressed={activeTab === "timetable"}
          className={`flex flex-1 items-center justify-center gap-2 border-l border-border px-4 py-2.5 text-sm font-semibold ${
            activeTab === "timetable" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"
          }`}
        >
          <Icon name="calendar-check" size={15} />
          Timetable
        </button>
      </div>

      <div className="mt-5">
        {activeTab === "timetable" ? (
          <ClassTimetableTab classId={classId} />
        ) : (
          <>
            {highlightId && !roster.some((s) => s.id === highlightId) && (
              <p className="mb-4 rounded-lg border border-dashed border-border bg-slate-50 px-4 py-3 text-sm text-muted">
                The highlighted student is not visible under the current filters.
              </p>
            )}

            <Card>
              <div className="flex flex-col gap-4 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-1 flex-col gap-4 sm:flex-row sm:items-center">
                  <Input
                    icon="search"
                    placeholder="Search Student Name or ID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="sm:max-w-xs"
                  />
                  <Toggle checked={unpaidOnly} onChange={setUnpaidOnly} label="Unpaid Only" />
                </div>
                {/* Row/box switcher lives in the action row, directly left
                 * of "Add New Student" — the two controls people use
                 * together stay together. */}
                <div className="flex items-center gap-3">
                  <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Roster view mode">
                    <button
                      type="button"
                      onClick={() => setRosterView("grid")}
                      aria-label="Show students as boxes"
                      aria-pressed={rosterView === "grid"}
                      className={`px-2.5 py-2 ${rosterView === "grid" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"}`}
                    >
                      <Icon name="grid" size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRosterView("rows")}
                      aria-label="Show students as rows"
                      aria-pressed={rosterView === "rows"}
                      className={`border-l border-border px-2.5 py-2 ${rosterView === "rows" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"}`}
                    >
                      <Icon name="list-checks" size={15} />
                    </button>
                  </div>
                  <Button onClick={() => setModalOpen(true)}>
                    <Icon name="plus" size={15} />
                    Add New Student
                  </Button>
                </div>
              </div>

              {roster.length === 0 ? (
                <p className="px-6 py-14 text-center text-sm text-muted">No students match the current filters.</p>
              ) : rosterView === "grid" ? (
                <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
                  {roster.map((student) => (
                    <RosterCard
                      key={student.id}
                      student={student}
                      canDelete={isSuperAdmin || can(access, "students", "delete")}
                      onSuspend={setSuspendTarget}
                    />
                  ))}
                </div>
              ) : (
                <Table>
                  <THead>
                    <tr>
                      <Th>Roll No</Th>
                      <Th>Student Name</Th>
                      <Th>Father&rsquo;s Name</Th>
                      <Th>Contact</Th>
                      <Th>Fee Status</Th>
                      <Th className="text-right">Actions</Th>
                    </tr>
                  </THead>
                  <tbody>
                    {roster.map((student) => (
                      <RosterRow
                        key={student.id}
                        student={student}
                        spotlight={student.id === highlightId}
                        canDelete={isSuperAdmin || can(access, "students", "delete")}
                        onSuspend={setSuspendTarget}
                      />
                    ))}
                  </tbody>
                </Table>
              )}

              <p className="border-t border-border px-6 py-4 text-sm text-muted">
                Showing 1 to {roster.length} of {rosterList.length} students
              </p>
            </Card>
          </>
        )}
      </div>

      <AddStudentModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        section={section}
        onEnrolled={(student) => {
          showToast("Student enrolled", `${student.name} has been added to ${classLabel(section.grade, section.section)}.`);
        }}
      />
      <ConfirmDialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Permanently delete class section"
        description={`This cannot be undone. Deleting ${classLabel(
          section.grade,
          section.section,
        )} also permanently deletes every student still in it — including suspended or graduated ones — along with their fees, invoices, and attendance. Timetable slots and attendance rows left over from past transfers are cleaned up too. Transfer anyone you want to keep first.`}
        confirmLabel="Delete Permanently"
      />
      <ConfirmDialog
        open={!!suspendTarget}
        onClose={() => setSuspendTarget(null)}
        onConfirm={() => suspendTarget && handleSuspend(suspendTarget)}
        title="Suspend student"
        description={
          suspendTarget
            ? `${suspendTarget.name} will be removed from active rosters and their portal login will be suspended. Nothing is erased — they can be reinstated later from the Students Directory.`
            : undefined
        }
        confirmLabel="Suspend Student"
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}

export default function ClassRosterPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = use(params);
  return (
    <Suspense fallback={null}>
      <ClassRosterContent classId={classId} />
    </Suspense>
  );
}
