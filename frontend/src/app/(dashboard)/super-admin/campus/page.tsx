"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { CampusEditModal } from "@/components/features/campus-edit-modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast, Toast } from "@/components/ui/toast";
import { useCampuses, useToggleArchiveCampus, useDeleteCampus } from "@/lib/api/campuses";
import { ApiError } from "@/lib/api-client";
import { useSession } from "@/lib/session";
import type { Campus } from "@/lib/types";

export default function CampusConfigurationPage() {
  const { data: campusList = [], isLoading, isError } = useCampuses();
  const toggleArchive = useToggleArchiveCampus();
  const deleteCampus = useDeleteCampus();
  const { user } = useSession();
  const isSuperAdmin = user?.role === "super_admin";
  const [editTarget, setEditTarget] = useState<Campus | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Campus | null>(null);
  const { toast, showToast, dismiss } = useToast();

  const handleToggleArchive = async (campus: Campus) => {
    try {
      const updated = await toggleArchive.mutateAsync(campus.id);
      showToast(
        updated.status === "Archived" ? "Campus archived" : "Campus restored",
        `${campus.name} is now ${updated.status.toLowerCase()}.`,
      );
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  const handleDelete = async (campus: Campus) => {
    try {
      await deleteCampus.mutateAsync(campus.id);
      showToast("Campus permanently deleted", `${campus.name} has been removed.`);
    } catch (err) {
      showToast("Could not delete this campus", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  return (
    <div>
      <PageHeader
        title="Campus Configuration"
        description="Manage facilities, rooms, and operational details for all locations."
        actions={
          <Link href="/super-admin/campus/new">
            <Button>
              <Icon name="plus" size={15} />
              Add New Campus
            </Button>
          </Link>
        }
      />

      {isLoading && <p className="text-sm text-muted">Loading campuses...</p>}
      {isError && <p className="text-sm text-critical">Could not load campuses. Please refresh the page.</p>}

      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {campusList.map((campus) => {
          const archived = campus.status === "Archived";
          return (
            <Card key={campus.id} className={`flex flex-col overflow-hidden ${archived ? "opacity-70" : ""}`}>
              <div className="relative flex h-28 items-center justify-center bg-brand-50">
                <Icon name="building" size={40} className="text-brand-200" />
                <Badge tone={archived ? "neutral" : "good"} className="absolute right-4 top-4" dot>
                  {campus.status}
                </Badge>
              </div>
              <div className="flex-1 px-6 py-5">
                <p className="text-lg font-bold text-navy-900">{campus.name}</p>
                <p className="mt-0.5 text-xs font-medium text-muted">{campus.campusCode}</p>
                <ul className="mt-3 space-y-2 text-sm text-muted">
                  <li className="flex items-center gap-2">
                    <Icon name="pin" size={14} />
                    {campus.location}
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name="building" size={14} />
                    {campus.rooms} Rooms Total
                  </li>
                  <li className="flex items-center gap-2">
                    <Icon name="clock" size={14} />
                    {campus.shift}
                  </li>
                  <li className="flex items-start gap-2">
                    <Icon name="list-checks" size={14} className="mt-0.5" />
                    {campus.facilities.length > 0 ? campus.facilities.join(", ") : "No facilities listed"}
                  </li>
                </ul>
              </div>
              <div className="flex gap-3 border-t border-border px-6 py-4">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => handleToggleArchive(campus)}
                  disabled={toggleArchive.isPending}
                >
                  <Icon name={archived ? "refresh" : "trash"} size={14} />
                  {archived ? "Restore" : "Archive"}
                </Button>
                <Button variant="dark" size="sm" className="flex-1" onClick={() => setEditTarget(campus)}>
                  <Icon name="pencil" size={14} />
                  Edit
                </Button>
                {isSuperAdmin && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-critical hover:bg-critical/5"
                    onClick={() => setDeleteTarget(campus)}
                    aria-label={`Permanently delete ${campus.name}`}
                  >
                    <Icon name="trash" size={14} />
                  </Button>
                )}
              </div>
            </Card>
          );
        })}

        <Link
          href="/super-admin/campus/new"
          className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-border text-center hover:border-brand-300 hover:bg-brand-50/40"
        >
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <Icon name="plus" size={22} />
          </span>
          <p className="mt-4 text-base font-bold text-navy-900">Configure New Campus</p>
          <p className="mt-1 max-w-[200px] text-sm text-muted">Set up a new location with rooms and facilities.</p>
        </Link>
      </div>

      <CampusEditModal
        campus={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={() => showToast("Campus updated", `${editTarget?.name} has been saved.`)}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Permanently delete campus"
        description={
          deleteTarget
            ? `This cannot be undone. ${deleteTarget.name} can only be deleted while completely empty — no students, teachers, classes, or financial records.`
            : undefined
        }
        confirmLabel="Delete Permanently"
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
