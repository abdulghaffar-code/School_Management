"use client";

import { useMemo, useState } from "react";
import { useAccess, can } from "@/lib/access";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td, Pagination } from "@/components/ui/table";
import { AddStudentModal } from "@/components/features/add-student-modal";
import { BulkImportModal } from "@/components/features/bulk-import-modal";
import { StudentEditModal } from "@/components/features/student-edit-modal";
import { PermanentlyDeleteStudentModal } from "@/components/features/permanently-delete-student-modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast, Toast } from "@/components/ui/toast";
import { useStudents, useArchiveStudent, useUnarchiveStudent } from "@/lib/api/students";
import { useClassSections } from "@/lib/api/classSections";
import { classLabel } from "@/lib/class-label";
import { usePersistentViewMode } from "@/lib/view-mode";
import { ApiError } from "@/lib/api-client";
import { useActiveCampusFilter, useSession } from "@/lib/session";
import type { Student } from "@/lib/types";

const PAGE_SIZE = 12;

/** Mobile-friendly directory card — the table row's data in box form:
 * photo, name, class, contacts, fee + lifecycle badges, and the same
 * icon actions, stacked readably instead of squeezed into one line. */
function StudentCard({
  student,
  canEdit,
  canDelete,
  isSuperAdmin,
  onEdit,
  onDelete,
  onReinstate,
  onPermanentDelete,
  reinstatePending,
}: {
  student: Student;
  canEdit: boolean;
  canDelete: boolean;
  isSuperAdmin: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onReinstate: () => void;
  onPermanentDelete: () => void;
  reinstatePending: boolean;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <Link href={`/super-admin/students/${student.id}`} className="flex min-w-0 items-center gap-3 hover:text-brand-600">
          <Avatar seed={student.photoSeed} size={40} />
          <span className="min-w-0">
            <span className="block truncate font-bold text-navy-900">{student.name}</span>
            <span className="block text-xs text-muted">{student.className}</span>
          </span>
        </Link>
        <Badge tone={STUDENT_STATUS_TONE[student.status]}>{student.status}</Badge>
      </div>
      <div className="mt-3 space-y-1 text-sm text-muted">
        <p className="flex items-center gap-2">
          <Icon name="id-card" size={13} /> {student.displayId} · Roll {student.rollNo}
        </p>
        <p className="flex items-center gap-2">
          <Icon name="phone" size={13} /> {student.contact || "—"}
        </p>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <Badge tone={feeStatusTone(student.feeStatus)} dot>
          {student.feeStatus}
        </Badge>
        <span className="flex items-center gap-1.5">
          <Link
            href={`/super-admin/students/${student.id}`}
            aria-label={`View ${student.name}`}
            title="View"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-slate-500 hover:border-brand-300 hover:text-brand-600"
          >
            <Icon name="eye" size={14} />
          </Link>
          <button
            type="button"
            aria-label={`Edit ${student.name}`}
            disabled={!canEdit}
            onClick={onEdit}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-slate-500 hover:border-brand-300 hover:text-brand-600 disabled:opacity-40"
          >
            <Icon name="pencil" size={14} />
          </button>
          {student.status === "Active" ? (
            <button
              type="button"
              aria-label={`Delete ${student.name}`}
              disabled={!canDelete}
              onClick={onDelete}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-slate-500 hover:border-critical/40 hover:text-critical disabled:opacity-40"
            >
              <Icon name="trash" size={14} />
            </button>
          ) : (
            <>
              <button
                type="button"
                aria-label={`Reinstate ${student.name}`}
                disabled={!canEdit || reinstatePending}
                onClick={onReinstate}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-slate-500 hover:border-good/40 hover:text-good disabled:opacity-40"
              >
                <Icon name="refresh" size={14} />
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  aria-label={`Permanently delete ${student.name}`}
                  disabled={!canDelete}
                  onClick={onPermanentDelete}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-slate-500 hover:border-critical/40 hover:text-critical disabled:opacity-40"
                >
                  <Icon name="trash" size={14} />
                </button>
              )}
            </>
          )}
        </span>
      </div>
    </Card>
  );
}

type StatusFilter = "Active" | "Graduated" | "Transferred" | "Archived" | "All";

const STATUS_FILTER_TO_API: Record<StatusFilter, "ACTIVE" | "GRADUATED" | "TRANSFERRED" | "ARCHIVED" | undefined> = {
  Active: "ACTIVE",
  Graduated: "GRADUATED",
  Transferred: "TRANSFERRED",
  Archived: "ARCHIVED",
  All: undefined,
};

const STUDENT_STATUS_TONE: Record<Student["status"], "good" | "neutral" | "warning" | "critical"> = {
  Active: "good",
  Graduated: "neutral",
  Transferred: "warning",
  Archived: "critical",
};

export default function StudentsDirectoryPage() {
  const campusId = useActiveCampusFilter();
  const { data: access } = useAccess();
  const { user } = useSession();
  const isSuperAdmin = user?.role === "super_admin";
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Active");
  const { data: studentList = [], isLoading, isError } = useStudents({ campusId, status: STATUS_FILTER_TO_API[statusFilter] });
  const { data: classSections = [] } = useClassSections({ campusId });
  const archiveStudent = useArchiveStudent();
  const unarchiveStudent = useUnarchiveStudent();
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [feeFilter, setFeeFilter] = useState("all");
  // Row (table) vs boxes (cards) directory layout — the same toggle the
  // Classes and class-detail pages use; boxes read better on phones.
  // Persisted — a refresh keeps whichever view (boxes/rows) was last used.
  const [directoryView, setDirectoryView] = usePersistentViewMode("students");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<Student | null>(null);
  const { toast, showToast, dismiss } = useToast();

  const filtered = useMemo(() => {
    return studentList.filter((student) => {
      if (search) {
        const q = search.toLowerCase();
        const matches =
          student.name.toLowerCase().includes(q) || student.rollNo.toLowerCase().includes(q) || student.displayId.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (classFilter !== "all" && student.classId !== classFilter) return false;
      if (feeFilter !== "all" && student.feeStatus !== feeFilter) return false;
      return true;
    });
  }, [studentList, search, classFilter, feeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const removeStudent = async (student: Student) => {
    try {
      await archiveStudent.mutateAsync({ id: student.id, status: "ARCHIVED" });
      showToast("Student archived", `${student.name} has been removed from the active directory.`);
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  /** Reinstates a graduated/transferred/archived student back to active
   * enrollment (and their portal login) — the reverse of the suspend/
   * archive action. */
  const reinstateStudent = async (student: Student) => {
    try {
      await unarchiveStudent.mutateAsync(student.id);
      showToast("Student reinstated", `${student.name} is active again.`);
    } catch (err) {
      showToast("Could not reinstate this student", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  return (
    <div>
      <PageHeader
        title="Students Directory"
        description="Manage student records, enrollment status, and fee tracking."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" disabled={!can(access, "students", "create") || !can(access, "students.classSections", "create") || !can(access, "students.academicStructure", "create")} onClick={() => setImportOpen(true)}>
              <Icon name="upload" size={15} />
              Import from Excel
            </Button>
            <Button disabled={!can(access, "students", "create")} onClick={() => setAddOpen(true)}>
              <Icon name="plus" size={15} />
              Add New Student
            </Button>
          </div>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row">
          <Input
            icon="search"
            placeholder="Search by name or ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="sm:max-w-xs"
          />
          <Select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
            }}
            className="sm:max-w-[180px]"
          >
            <option value="all">All Classes</option>
            {classSections.map((section) => (
              <option key={section.id} value={section.id}>
                {/* Same display style as the Classes page's cards — one
                 * formatter, one naming convention site-wide. */}
                {classLabel(section.grade, section.section)}
              </option>
            ))}
          </Select>
          <Select
            value={feeFilter}
            onChange={(e) => {
              setFeeFilter(e.target.value);
              setPage(1);
            }}
            className="sm:max-w-[160px]"
          >
            <option value="all">Fee Status</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending</option>
            <option value="Overdue">Overdue</option>
          </Select>
          <Select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StatusFilter);
              setPage(1);
            }}
            className="sm:max-w-[160px]"
          >
            <option value="Active">Active</option>
            <option value="Graduated">Graduated</option>
            <option value="Transferred">Transferred</option>
            <option value="Archived">Archived</option>
            <option value="All">All Statuses</option>
          </Select>
          {/* Row/box switcher — same as the Classes page's pattern. */}
          <div className="flex overflow-hidden rounded-lg border border-border sm:ml-auto" role="group" aria-label="Directory view mode">
            <button
              type="button"
              onClick={() => setDirectoryView("grid")}
              aria-label="Show students as boxes"
              aria-pressed={directoryView === "grid"}
              className={`px-2.5 py-2 ${directoryView === "grid" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"}`}
            >
              <Icon name="grid" size={15} />
            </button>
            <button
              type="button"
              onClick={() => setDirectoryView("rows")}
              aria-label="Show students as rows"
              aria-pressed={directoryView === "rows"}
              className={`border-l border-border px-2.5 py-2 ${directoryView === "rows" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"}`}
            >
              <Icon name="list-checks" size={15} />
            </button>
          </div>
        </div>

        {isLoading && <p className="px-6 py-14 text-center text-sm text-muted">Loading students...</p>}
        {isError && <p className="px-6 py-14 text-center text-sm text-critical">Could not load students. Please refresh the page.</p>}

        {!isLoading && !isError && paged.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">No students match the current filters.</p>
        ) : (
          !isLoading &&
          !isError &&
          (directoryView === "grid" ? (
            <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
              {paged.map((student) => (
                <StudentCard
                  key={student.id}
                  student={student}
                  canEdit={can(access, "students", "edit")}
                  canDelete={can(access, "students", "delete")}
                  isSuperAdmin={isSuperAdmin}
                  onEdit={() => setEditTarget(student)}
                  onDelete={() => setDeleteTarget(student)}
                  onReinstate={() => reinstateStudent(student)}
                  onPermanentDelete={() => setPermanentDeleteTarget(student)}
                  reinstatePending={unarchiveStudent.isPending}
                />
              ))}
            </div>
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th>Student ID</Th>
                  <Th>Student Name</Th>
                  <Th>Grade or Section</Th>
                  <Th>Parent Contact</Th>
                  <Th>Fee Status</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </THead>
              <tbody>
                {paged.map((student) => (
                  <Tr key={student.id}>
                    <Td className="font-mono text-xs text-muted">{student.displayId}</Td>
                    <Td>
                      <Link href={`/super-admin/students/${student.id}`} className="flex items-center gap-3 hover:text-brand-600">
                        <Avatar seed={student.photoSeed} size={32} />
                        <span className="font-semibold">{student.name}</span>
                      </Link>
                    </Td>
                    <Td className="text-muted">{student.className}</Td>
                    <Td className="text-muted">{student.contact}</Td>
                    <Td>
                      <Badge tone={feeStatusTone(student.feeStatus)} dot>
                        {student.feeStatus}
                      </Badge>
                    </Td>
                    <Td>
                      <Badge tone={STUDENT_STATUS_TONE[student.status]}>{student.status}</Badge>
                    </Td>
                    <Td className="text-right">
                      <span className="inline-flex items-center gap-3 text-slate-400">
                        <Link href={`/super-admin/students/${student.id}`} aria-label={`View ${student.name}`} className="hover:text-brand-600">
                          <Icon name="eye" size={16} />
                        </Link>
                        <button
                          type="button"
                          aria-label={`Edit ${student.name}`}
                          disabled={!can(access, "students", "edit")} onClick={() => setEditTarget(student)}
                          className="hover:text-brand-600"
                        >
                          <Icon name="pencil" size={16} />
                        </button>
                        {student.status === "Active" ? (
                          <button
                            type="button"
                            aria-label={`Delete ${student.name}`}
                            disabled={!can(access, "students", "delete")} onClick={() => setDeleteTarget(student)}
                            className="hover:text-critical"
                          >
                            <Icon name="trash" size={16} />
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              aria-label={`Reinstate ${student.name}`}
                              disabled={!can(access, "students", "edit") || unarchiveStudent.isPending}
                              onClick={() => reinstateStudent(student)}
                              className="hover:text-good"
                            >
                              <Icon name="refresh" size={16} />
                            </button>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                aria-label={`Permanently delete ${student.name}`}
                                disabled={!can(access, "students", "delete")} onClick={() => setPermanentDeleteTarget(student)}
                                className="hover:text-critical"
                              >
                                <Icon name="trash" size={16} />
                              </button>
                            )}
                          </>
                        )}
                      </span>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          ))
        )}

        <div className="flex flex-col gap-3 border-t border-border p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">
            Showing {paged.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1} to {(page - 1) * PAGE_SIZE + paged.length} of {filtered.length} entries
          </p>
          <Pagination page={page} totalPages={totalPages} onChange={setPage} />
        </div>
      </Card>

      <AddStudentModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onEnrolled={(student) => {
          showToast("Student enrolled", `${student.name} has been added to ${student.className}.`);
        }}
      />
      <BulkImportModal open={importOpen} onClose={() => setImportOpen(false)} entity="students" />
      <StudentEditModal
        student={editTarget}
        onClose={() => setEditTarget(null)}
        onSave={(updated) => {
          showToast("Profile updated", `${updated.name}'s profile has been saved.`);
        }}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && removeStudent(deleteTarget)}
        title="Remove student record"
        description={deleteTarget ? `Are you sure you want to remove ${deleteTarget.name} from the directory?` : undefined}
        confirmLabel="Delete Student"
      />
      <PermanentlyDeleteStudentModal
        open={!!permanentDeleteTarget}
        student={permanentDeleteTarget}
        onClose={() => setPermanentDeleteTarget(null)}
        onDeleted={(name) => showToast("Student permanently deleted", `${name}'s records have been erased.`)}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
