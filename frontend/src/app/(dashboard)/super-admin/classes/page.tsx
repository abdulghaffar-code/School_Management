"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { AddClassModal } from "@/components/features/add-class-modal";
import { useToast, Toast } from "@/components/ui/toast";
import { useClassSections, useArchiveClassSection, useDeleteClassSection } from "@/lib/api/classSections";
import { useActiveCampusFilter, useSession } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import type { ClassSection } from "@/lib/types";

const sectionIcons = ["book", "flask", "pencil", "bar-chart"] as const;

export default function ClassesDirectoryPage() {
  const campusId = useActiveCampusFilter();
  const { user } = useSession();
  const isSuperAdmin = user?.role === "super_admin";
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "ARCHIVED">("ACTIVE");
  const { data: sections = [], isLoading, isError } = useClassSections({ campusId, status: statusFilter });
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClassSection | null>(null);
  const archiveSection = useArchiveClassSection();
  const deleteSection = useDeleteClassSection();
  const { toast, showToast, dismiss } = useToast();

  const handleToggleArchive = async (section: ClassSection) => {
    try {
      const updated = await archiveSection.mutateAsync(section.id);
      showToast(
        updated.status === "Archived" ? "Class archived" : "Class restored",
        `${section.grade}, Section ${section.section} is now ${updated.status.toLowerCase()}.`,
      );
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  const handleDelete = async (section: ClassSection) => {
    try {
      await deleteSection.mutateAsync(section.id);
      showToast("Class permanently deleted", `${section.grade}, Section ${section.section} has been removed.`);
    } catch (err) {
      showToast("Could not delete this class", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  return (
    <div>
      <PageHeader
        title="Classes Directory"
        description="Select a class to manage students, fee status, and enrollments"
        actions={
          <div className="flex items-center gap-3">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "ACTIVE" | "ARCHIVED")} className="sm:max-w-[160px]">
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
            <Button onClick={() => setModalOpen(true)}>
              <Icon name="plus" size={15} />
              Add New Class
            </Button>
          </div>
        }
      />

      {isLoading && <p className="px-6 py-14 text-center text-sm text-muted">Loading classes...</p>}
      {isError && <p className="px-6 py-14 text-center text-sm text-critical">Could not load classes. Please refresh the page.</p>}
      {!isLoading && !isError && sections.length === 0 && (
        <p className="px-6 py-14 text-center text-sm text-muted">No {statusFilter === "ARCHIVED" ? "archived" : "active"} classes found.</p>
      )}

      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {sections.map((section, index) => (
          <Card key={section.id} className="p-6">
            <div className="flex items-start justify-between">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-navy-900">
                <Icon name={sectionIcons[index % sectionIcons.length]} size={20} />
              </span>
              <Badge tone="info">{section.code}</Badge>
            </div>
            <p className="mt-4 text-lg font-bold text-navy-900">
              {section.grade}, Section {section.section}
            </p>
            {section.subjectFocus && <p className="text-sm text-muted">{section.subjectFocus}</p>}
            <div className="mt-4 space-y-1.5 text-sm text-navy-900">
              <p className="flex items-center gap-2">
                <Icon name="user-check" size={14} className="text-slate-400" />
                {section.teacherName}
              </p>
              <p className="flex items-center gap-2">
                <Icon name="users" size={14} className="text-slate-400" />
                {section.studentsEnrolled} Students Enrolled
              </p>
            </div>
            <Link href={`/super-admin/classes/${section.id}`}>
              <Button className="mt-5 w-full">
                Open Class
                <Icon name="arrow-right" size={15} />
              </Button>
            </Link>
            <div className="mt-3 flex gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => handleToggleArchive(section)} disabled={archiveSection.isPending}>
                <Icon name={section.status === "Archived" ? "refresh" : "trash"} size={14} />
                {section.status === "Archived" ? "Restore" : "Archive"}
              </Button>
              {isSuperAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-critical hover:bg-critical/5"
                  onClick={() => setDeleteTarget(section)}
                  aria-label={`Permanently delete ${section.grade}, Section ${section.section}`}
                >
                  <Icon name="trash" size={14} />
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <AddClassModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={(section) => {
          showToast("Class created", `${section.grade}, Section ${section.section} has been added.`);
        }}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Permanently delete class section"
        description={
          deleteTarget
            ? `This cannot be undone. ${deleteTarget.grade}, Section ${deleteTarget.section} can only be deleted while completely empty — no students (of any status), timetable slots, or attendance history.`
            : undefined
        }
        confirmLabel="Delete Permanently"
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
