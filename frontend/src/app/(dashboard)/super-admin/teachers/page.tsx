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
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { AddTeacherModal } from "@/components/features/add-teacher-modal";
import { TeacherEditModal } from "@/components/features/teacher-edit-modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast, Toast } from "@/components/ui/toast";
import { useTeachers, useArchiveTeacher } from "@/lib/api/teachers";
import { useDepartments } from "@/lib/api/departments";
import { ApiError } from "@/lib/api-client";
import { useActiveCampusFilter } from "@/lib/session";
import type { Teacher } from "@/lib/types";

export default function TeachersDirectoryPage() {
  const campusId = useActiveCampusFilter();
  const { data: access } = useAccess();
  const { data: teacherList = [], isLoading, isError } = useTeachers({ campusId });
  const { data: departments = [] } = useDepartments();
  const archiveTeacher = useArchiveTeacher();
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("all");
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Teacher | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null);
  const { toast, showToast, dismiss } = useToast();

  const filtered = useMemo(() => {
    return teacherList.filter((teacher) => {
      if (search && !teacher.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (department !== "all" && teacher.department !== department) return false;
      return true;
    });
  }, [teacherList, search, department]);

  const removeTeacher = async (teacher: Teacher) => {
    try {
      await archiveTeacher.mutateAsync(teacher.id);
      showToast("Teacher archived", `${teacher.name} has been removed from the active directory.`);
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  return (
    <div>
      <PageHeader
        title="Teachers Directory"
        description="Manage teacher profiles, department mapping, and salary status."
        actions={
          <Button disabled={!can(access, "teachers", "create")} onClick={() => setAddOpen(true)}>
            <Icon name="plus" size={15} />
            Add New Teacher
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row">
          <Input
            icon="search"
            placeholder="Search by name or employee ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="sm:max-w-xs"
          />
          <Select value={department} onChange={(e) => setDepartment(e.target.value)} className="sm:max-w-[200px]">
            <option value="all">All Departments</option>
            {departments.map((dep) => (
              <option key={dep.id} value={dep.name}>
                {dep.name}
              </option>
            ))}
          </Select>
        </div>

        {isLoading && <p className="px-6 py-14 text-center text-sm text-muted">Loading teachers...</p>}
        {isError && <p className="px-6 py-14 text-center text-sm text-critical">Could not load teachers. Please refresh the page.</p>}

        {!isLoading && !isError && filtered.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">No teachers match the current filters.</p>
        ) : (
          !isLoading &&
          !isError && (
            <Table>
              <THead>
                <tr>
                  <Th>Employee ID</Th>
                  <Th>Teacher Name</Th>
                  <Th>Department</Th>
                  <Th>Contact</Th>
                  <Th>Salary Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </THead>
              <tbody>
                {filtered.map((teacher) => (
                  <Tr key={teacher.id}>
                    <Td className="font-mono text-xs text-muted">{teacher.employeeId}</Td>
                    <Td>
                      <Link href={`/super-admin/teachers/${teacher.id}`} className="flex items-center gap-3 hover:text-brand-600">
                        <Avatar seed={teacher.photoSeed} size={32} />
                        <span className="font-semibold">{teacher.name}</span>
                      </Link>
                    </Td>
                    <Td className="text-muted">{teacher.department}</Td>
                    <Td className="text-muted">{teacher.contact}</Td>
                    <Td>
                      <Badge tone={feeStatusTone(teacher.salaryStatus)} dot>
                        {teacher.salaryStatus}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      <span className="inline-flex items-center gap-3 text-slate-400">
                        <Link href={`/super-admin/teachers/${teacher.id}`} aria-label={`View ${teacher.name}`} className="hover:text-brand-600">
                          <Icon name="eye" size={16} />
                        </Link>
                        <button
                          type="button"
                          aria-label={`Edit ${teacher.name}`}
                          disabled={!can(access, "teachers", "edit")} onClick={() => setEditTarget(teacher)}
                          className="hover:text-brand-600"
                        >
                          <Icon name="pencil" size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${teacher.name}`}
                          disabled={!can(access, "teachers", "delete")} onClick={() => setDeleteTarget(teacher)}
                          className="hover:text-critical"
                        >
                          <Icon name="trash" size={16} />
                        </button>
                      </span>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )
        )}
        <p className="border-t border-border px-6 py-4 text-sm text-muted">
          Showing 1 to {filtered.length} of {teacherList.length} teachers
        </p>
      </Card>

      <AddTeacherModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdded={(teacher) => {
          showToast("Teacher added", `${teacher.name} has been added to ${teacher.department}.`);
        }}
      />
      <TeacherEditModal
        teacher={editTarget}
        onClose={() => setEditTarget(null)}
        onSave={(updated) => {
          showToast("Profile updated", `${updated.name}'s profile has been saved.`);
        }}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && removeTeacher(deleteTarget)}
        title="Remove teacher record"
        description={deleteTarget ? `Are you sure you want to remove ${deleteTarget.name} from the directory?` : undefined}
        confirmLabel="Delete Teacher"
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
