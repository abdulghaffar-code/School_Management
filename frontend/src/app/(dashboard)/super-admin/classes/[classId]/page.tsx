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
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ProfileTabs } from "@/components/features/profile-header";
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
import { classLabel } from "@/lib/class-label";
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
          <Link href={`/super-admin/students/${student.id}`} className="text-sm font-semibold text-brand-600 hover:text-brand-700">
            View Details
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

  const metaFields: { label: string; value: ReactNode }[] = [
    {
      label: "Homeroom Teacher",
      value: section.teacherId ? (
        <Link href={`/super-admin/teachers/${section.teacherId}`} className="text-brand-600 hover:text-brand-700">
          {section.teacherName}
        </Link>
      ) : (
        <span className="text-muted">Unassigned</span>
      ),
    },
    { label: "Campus", value: campus?.name ?? "—" },
    { label: "Room", value: section.room ?? "—" },
    { label: "Capacity", value: section.capacity ? String(section.capacity) : "—" },
    { label: "Students Enrolled", value: String(section.studentsEnrolled) },
  ];
  if (section.subjectFocus) metaFields.push({ label: "Subject Focus", value: section.subjectFocus });

  return (
    <Card className="mb-5 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xl font-extrabold text-navy-900">{classLabel(section.grade, section.section)}</p>
        <Badge tone={section.status === "Active" ? "good" : "neutral"} dot>
          {section.status}
        </Badge>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-5 border-t border-border pt-5 sm:grid-cols-3 lg:grid-cols-5">
        {metaFields.map((field) => (
          <div key={field.label}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{field.label}</p>
            <p className="mt-1 text-sm font-semibold text-navy-900">{field.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 border-t border-border pt-5">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Subjects</p>
        {subjects.length === 0 ? (
          <p className="text-sm text-muted">
            {grade?.grade ?? "This grade"} has no subjects configured yet.{" "}
            <Link href="/super-admin/settings/subjects-fee" className="font-semibold text-brand-600 hover:text-brand-700">
              Add subjects
            </Link>
            .
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {subjects.map((subject) => (
              <Badge key={subject.id} tone="info">
                {subject.icon ? `${subject.icon} ` : ""}
                {subject.name}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 border-t border-border pt-5">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Fee Structure</p>
        {feeStructure.length === 0 ? (
          <p className="text-sm text-muted">
            {grade?.grade ?? "This grade"} has no fee heads configured yet.{" "}
            <Link href="/super-admin/settings/subjects-fee" className="font-semibold text-brand-600 hover:text-brand-700">
              Configure fee
            </Link>
            .
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-border">
            {feeStructure.map((item, index) => (
              <div
                key={item.id}
                className={`flex items-center justify-between px-4 py-2.5 text-sm ${index > 0 ? "border-t border-dashed border-border" : ""}`}
              >
                <span className="text-navy-900">{item.label}</span>
                <span className="font-medium text-navy-900">PKR {item.amount.toFixed(2)}</span>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-border bg-brand-50 px-4 py-2.5">
              <span className="text-sm font-bold text-navy-900">Monthly Total</span>
              <span className="text-sm font-bold text-navy-900">PKR {monthlyTotal.toFixed(2)}</span>
            </div>
          </div>
        )}
      </div>
    </Card>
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

      <ProfileTabs
        tabs={[
          { label: "Students", value: "students" },
          { label: "Timetable", value: "timetable" },
        ]}
        value={activeTab}
        onChange={(v) => setActiveTab(v as "students" | "timetable")}
      />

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
                  <Toggle checked={unpaidOnly} onChange={setUnpaidOnly} label="Show Unpaid Fee Students Only" />
                </div>
                <Button onClick={() => setModalOpen(true)}>
                  <Icon name="plus" size={15} />
                  Add New Student to Class
                </Button>
              </div>

              {roster.length === 0 ? (
                <p className="px-6 py-14 text-center text-sm text-muted">No students match the current filters.</p>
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
        description={`This cannot be undone. ${classLabel(section.grade, section.section)} can only be deleted while completely empty — no students (of any status), timetable slots, or attendance history.`}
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
