"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast, Toast } from "@/components/ui/toast";
import { useCampuses } from "@/lib/api/campuses";
import { useTrashedGrades, useRestoreGrade, usePermanentlyDeleteGrade } from "@/lib/api/grades";
import { useSession } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import { formatDisplayDate } from "@/lib/format";
import type { TrashedGrade } from "@/lib/types";

/** Settings → Trash — every deleted class lands here instead of vanishing.
 * Restore puts the class (with its whole subjects/fee setup) back into
 * every picker site-wide; Delete Forever is the irreversible endpoint
 * that also removes the class's remaining sections and, with them, each
 * of those sections' students with all their history (Super-Admin-only,
 * enforced server-side and mirrored here by hiding the button). */
export default function TrashPage() {
  const { user } = useSession();
  const isSuperAdmin = user?.role === "super_admin";
  const { data: campuses = [] } = useCampuses();
  const [campusId, setCampusId] = useState("");
  const effectiveCampusId = campusId || user?.campusId || campuses[0]?.id || "";

  const { data: trashed = [], isLoading } = useTrashedGrades(effectiveCampusId || undefined);
  const restoreGrade = useRestoreGrade();
  const permanentlyDelete = usePermanentlyDeleteGrade();
  const [deleteTarget, setDeleteTarget] = useState<TrashedGrade | null>(null);
  const { toast, showToast, dismiss } = useToast();

  const handleRestore = async (grade: TrashedGrade) => {
    try {
      await restoreGrade.mutateAsync(grade.id);
      showToast("Class restored", `${grade.grade} is back in every list with its subjects and fee setup.`);
    } catch (err) {
      showToast("Could not restore the class", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  const handlePermanentDelete = async () => {
    if (!deleteTarget) return;
    try {
      await permanentlyDelete.mutateAsync(deleteTarget.id);
      showToast("Permanently deleted", `${deleteTarget.grade} and everything under it has been removed for good.`);
    } catch (err) {
      showToast("Could not delete permanently", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  return (
    <div>
      <SettingsTabs />
      <PageHeader
        title="Trash"
        description="Deleted classes are kept here — restore them anytime, or remove them permanently."
      />

      <div className="mb-5 flex items-start gap-3 rounded-lg border border-info bg-info-bg px-4 py-3 text-sm text-info">
        <Icon name="info" size={16} className="mt-0.5 shrink-0" />
        <p>
          A class reaches this Trash when it is deleted from Subjects &amp; Fee, or when its last class section is
          deleted or archived on the Classes page. Restore brings it back everywhere; permanent delete cannot be
          undone and also removes any class sections and students still filed under the class.
        </p>
      </div>

      {campuses.length > 1 && (
        <Card className="mb-5 p-5">
          <Field label="Campus" className="max-w-xs">
            <Select value={effectiveCampusId} onChange={(e) => setCampusId(e.target.value)}>
              {campuses
                .filter((c) => c.status === "Active")
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          </Field>
        </Card>
      )}

      {isLoading ? (
        <p className="px-6 py-14 text-center text-sm text-muted">Loading trash...</p>
      ) : trashed.length === 0 ? (
        <EmptyState icon="trash" title="Trash is empty" description="Deleted classes will appear here until you restore them or delete them permanently." />
      ) : (
        <div className="space-y-3">
          {trashed.map((grade) => {
            const totalFee = grade.feeStructure.reduce((sum, fee) => sum + fee.amount, 0);
            return (
              <Card key={grade.id} className="p-5">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-navy-900">
                    <Icon name="book" size={20} />
                  </span>
                  <div className="min-w-[160px] flex-1">
                    <p className="flex items-center gap-2 text-lg font-bold text-navy-900">
                      {grade.grade}
                      <Badge tone="neutral">{grade.shortCode}</Badge>
                    </p>
                    <p className="text-sm text-muted">
                      Deleted {formatDisplayDate(grade.deletedAt)} &middot; {grade.subjects.length} subject
                      {grade.subjects.length === 1 ? "" : "s"} &middot; Total Fee PKR {totalFee.toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => handleRestore(grade)} disabled={restoreGrade.isPending}>
                      <Icon name="refresh" size={14} />
                      Restore
                    </Button>
                    {isSuperAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-critical hover:bg-critical/5"
                        onClick={() => setDeleteTarget(grade)}
                        aria-label={`Permanently delete ${grade.grade}`}
                      >
                        <Icon name="trash" size={14} />
                        Delete Forever
                      </Button>
                    )}
                  </div>
                </div>
                {grade.activeSectionCount > 0 && (
                  <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-warning/5 px-3 py-2 text-xs font-medium text-warning">
                    <Icon name="info" size={13} />
                    {grade.activeSectionCount} active class section{grade.activeSectionCount === 1 ? "" : "s"} still
                    {grade.activeSectionCount === 1 ? "s" : ""} under this class — permanent delete removes them and
                    every enrolled student with their records.
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handlePermanentDelete}
        title="Delete permanently?"
        description={
          deleteTarget
            ? `This cannot be undone. ${deleteTarget.grade} is removed with its subjects and fee setup, its class sections, and every student in those sections with their fee and attendance history.`
            : undefined
        }
        confirmLabel={permanentlyDelete.isPending ? "Deleting..." : "Delete Forever"}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
