"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Avatar } from "@/components/ui/avatar";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast, Toast } from "@/components/ui/toast";
import { DepartmentModal } from "@/components/features/department-modal";
import { useDepartments, useDeleteDepartment } from "@/lib/api/departments";
import { useTeachers } from "@/lib/api/teachers";
import { useActiveCampusFilter } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import type { Department } from "@/lib/types";

export default function DepartmentManagementPage() {
  const { data: departments = [], isLoading } = useDepartments();
  // Only the active campus's teachers can be appointed head of a
  // department — mirrors the campus badge in the Topbar.
  const campusId = useActiveCampusFilter();
  const { data: teachers = [] } = useTeachers(campusId ? { campusId } : {});
  const deleteDepartment = useDeleteDepartment();
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Department | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);
  const { toast, showToast, dismiss } = useToast();

  const openAdd = () => {
    setEditTarget(null);
    setModalOpen(true);
  };
  const openEdit = (dep: Department) => {
    setEditTarget(dep);
    setModalOpen(true);
  };

  const handleDelete = async (dep: Department) => {
    try {
      await deleteDepartment.mutateAsync(dep.id);
      showToast("Department deleted", `${dep.name} has been removed from the directory.`);
    } catch (err) {
      showToast("Could not delete this department", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  return (
    <div>
      <SettingsTabs />
      <PageHeader
        title="Department Management"
        description="Create, configure, and manage institutional departments and assign department heads"
        actions={
          <Button onClick={openAdd}>
            <Icon name="plus" size={15} />
            Add Department
          </Button>
        }
      />

      <Card>
        <div className="flex items-center justify-between border-b border-border px-6 py-5">
          <CardTitle>Departments Directory</CardTitle>
        </div>
        {isLoading ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading departments...</p>
        ) : departments.length === 0 ? (
          <EmptyState
            icon="building"
            title="No departments yet"
            description="Add a department to start mapping teachers and roles to it."
            action={
              <Button onClick={openAdd}>
                <Icon name="plus" size={15} />
                Add Department
              </Button>
            }
          />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Department</Th>
                <Th>Code</Th>
                <Th>Head of Dept.</Th>
                <Th>Staff</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </THead>
            <tbody>
              {departments.map((dep) => (
                <Tr key={dep.id}>
                  <Td className="font-semibold">{dep.name}</Td>
                  <Td>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-navy-900">{dep.code}</span>
                  </Td>
                  <Td>
                    <span className="flex items-center gap-2.5">
                      <Avatar seed={dep.headPhotoSeed} size={28} />
                      {dep.headName}
                    </span>
                  </Td>
                  <Td>{dep.staffCount}</Td>
                  <Td className="text-right">
                    <span className="inline-flex items-center justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => openEdit(dep)}>
                        <Icon name="pencil" size={13} />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-critical hover:bg-critical/5"
                        onClick={() => setDeleteTarget(dep)}
                        aria-label={`Delete ${dep.name}`}
                        disabled={deleteDepartment.isPending}
                      >
                        <Icon name="trash" size={13} />
                      </Button>
                    </span>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <DepartmentModal
        open={modalOpen}
        department={editTarget}
        teachers={teachers}
        onClose={() => setModalOpen(false)}
        onSaved={(name) =>
          showToast(
            editTarget ? "Department updated" : "Department added",
            editTarget ? `${name} has been saved.` : `${name} has been added to the directory.`
          )
        }
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Delete department"
        description={
          deleteTarget
            ? `${deleteTarget.name} will be permanently removed. Departments with active teachers cannot be deleted.`
            : undefined
        }
        confirmLabel="Delete Department"
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
