"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { SubjectModal } from "@/components/features/subject-modal";
import { FeeHeadModal } from "@/components/features/fee-head-modal";
import { QuickAddPanel } from "@/components/features/quick-add-subject-fee-panel";
import { SubjectPlanPanel } from "@/components/features/subject-plan-panel";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast, Toast } from "@/components/ui/toast";
import { useGrades, useUpdateGrade, useTrashGrade } from "@/lib/api/grades";
import { useClassSections } from "@/lib/api/classSections";
import { useCampuses } from "@/lib/api/campuses";
import { useActiveCampusFilter } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import { SUBJECT_ICON_TINTS } from "@/lib/subject-icons";
import type { FeeHead, GradeSubject, GradeSubjectFeeConfig } from "@/lib/types";

export default function SubjectFeeSetupPage() {
  // Classes (and their subjects/fees) are campus-scoped — switching the
  // picker re-fetches that campus's own list, and every campus configures
  // its own from scratch.
  const campusId = useActiveCampusFilter();
  const { data: campuses = [] } = useCampuses();
  const { data: configs = [], isLoading } = useGrades(campusId);
  const updateGrade = useUpdateGrade();
  // The class sequence set by drag-and-drop on the Classes page
  // (ClassSection.displayOrder) is the one true order site-wide — this
  // page's grade list follows it too: a grade sits where its first
  // section appears in that sequence, not where the legacy grade-level
  // displayOrder says. Grades with no active section keep their old
  // order at the end.
  const { data: sections = [] } = useClassSections({ campusId: campusId || undefined });
  const orderedConfigs = useMemo(() => {
    if (sections.length === 0) return configs;
    const firstPosition = new Map<string, number>();
    for (const section of sections) {
      if (!firstPosition.has(section.gradeId)) firstPosition.set(section.gradeId, firstPosition.size);
    }
    return [...configs].sort(
      (a, b) => (firstPosition.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (firstPosition.get(b.id) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [configs, sections]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [subjectModal, setSubjectModal] = useState<{ gradeId: string; subject: GradeSubject | null } | null>(null);
  const [feeModal, setFeeModal] = useState<{ gradeId: string; feeHead: FeeHead | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GradeSubjectFeeConfig | null>(null);
  const trashGrade = useTrashGrade();
  const { toast, showToast, dismiss } = useToast();

  const activeCampusName = campuses.find((c) => c.id === campusId)?.name;

  const reportError = (err: unknown, fallback: string) =>
    showToast("Something went wrong", err instanceof ApiError ? err.message : fallback, "critical");

  const saveSubject = async (gradeId: string, subject: GradeSubject) => {
    const config = configs.find((c) => c.id === gradeId);
    if (!config) return;
    const exists = config.subjects.some((s) => s.id === subject.id);
    const subjects = exists
      ? config.subjects.map((s) => (s.id === subject.id ? subject : s))
      : [...config.subjects, subject];
    try {
      // The backend replaces a grade's whole subjects list on every PATCH
      // (no per-item CRUD), so the full merged array is sent each time —
      // { id, icon } round-trip harmlessly; the server re-resolves the
      // subject by name and ignores the client-side id.
      await updateGrade.mutateAsync({ id: gradeId, input: { subjects } });
      showToast(exists ? "Subject updated" : "Subject added", `${subject.name} has been saved.`);
    } catch (err) {
      reportError(err, "Unable to save the subject. Please try again.");
    }
  };

  /** Quick Add path: append one subject/fee to a class and return — the
   * panel clears its input for the next entry. Same full-list PATCH as the
   * modal path (the backend replaces the whole list), just without the
   * modal open/close cycle per entry. */
  const quickSaveSubject = async (gradeId: string, subject: { name: string; icon: string }) => {
    const config = configs.find((c) => c.id === gradeId);
    if (!config) return;
    await updateGrade.mutateAsync({ id: gradeId, input: { subjects: [...config.subjects, subject] } });
    showToast("Subject added", `${subject.name} has been saved.`);
  };

  const quickSaveFee = async (gradeId: string, feeHead: { label: string; amount: number }) => {
    const config = configs.find((c) => c.id === gradeId);
    if (!config) return;
    await updateGrade.mutateAsync({ id: gradeId, input: { feeHeads: [...config.feeStructure, feeHead] } });
    showToast("Fee head added", `${feeHead.label} has been saved.`);
  };

  /** Subject Plans path: merge the plan's subjects into every selected
   * class in one PATCH per class. Each subject is sent with its CURRENT
   * catalog icon (looked up from the loaded grade list — Subject rows are
   * shared campus-wide and findOrCreateSubject syncs the icon on match),
   * falling back to the generic book icon for a subject the campus hasn't
   * used anywhere yet. Merge is name-based and case-insensitive, so a
   * class that already offers some of the plan's subjects never ends up
   * with duplicate rows. */
  const quickApplyPlan = async (targetGradeIds: string[], subjectNames: string[]) => {
    const iconByName = new Map(configs.flatMap((c) => c.subjects).map((s) => [s.name.toLowerCase(), s.icon]));
    try {
      for (const targetId of targetGradeIds) {
        const config = configs.find((c) => c.id === targetId);
        if (!config) continue;
        const existingLower = new Set(config.subjects.map((s) => s.name.toLowerCase()));
        const merged = [
          ...config.subjects,
          ...subjectNames
            .filter((name) => !existingLower.has(name.toLowerCase()))
            .map((name) => ({ name, icon: iconByName.get(name.toLowerCase()) ?? "book" })),
        ];
        await updateGrade.mutateAsync({ id: targetId, input: { subjects: merged } });
      }
      showToast(
        "Plan applied",
        `${subjectNames.length} subject${subjectNames.length === 1 ? "" : "s"} merged into ${targetGradeIds.length} class${targetGradeIds.length === 1 ? "" : "es"} (already-present ones were skipped).`,
      );
    } catch (err) {
      reportError(err, "Unable to apply the plan. Please try again.");
      throw err;
    }
  };

  const removeSubject = async (gradeId: string, subject: GradeSubject) => {
    const config = configs.find((c) => c.id === gradeId);
    if (!config) return;
    const subjects = config.subjects.filter((s) => s.id !== subject.id);
    try {
      await updateGrade.mutateAsync({ id: gradeId, input: { subjects } });
      showToast("Subject removed", `${subject.name} has been removed from this grade.`);
    } catch (err) {
      reportError(err, "Unable to remove the subject. Please try again.");
    }
  };

  const saveFeeHead = async (gradeId: string, feeHead: FeeHead) => {
    const config = configs.find((c) => c.id === gradeId);
    if (!config) return;
    const exists = config.feeStructure.some((f) => f.id === feeHead.id);
    const feeHeads = exists
      ? config.feeStructure.map((f) => (f.id === feeHead.id ? feeHead : f))
      : [...config.feeStructure, feeHead];
    try {
      await updateGrade.mutateAsync({ id: gradeId, input: { feeHeads } });
      showToast(exists ? "Fee head updated" : "Fee head added", `${feeHead.label} has been saved.`);
    } catch (err) {
      reportError(err, "Unable to save the fee head. Please try again.");
    }
  };

  const removeFeeHead = async (gradeId: string, feeHead: FeeHead) => {
    const config = configs.find((c) => c.id === gradeId);
    if (!config) return;
    const feeHeads = config.feeStructure.filter((f) => f.id !== feeHead.id);
    try {
      await updateGrade.mutateAsync({ id: gradeId, input: { feeHeads } });
      showToast("Fee head removed", `${feeHead.label} has been removed from this grade.`);
    } catch (err) {
      reportError(err, "Unable to remove the fee head. Please try again.");
    }
  };

  /** Trash (soft delete): the class and its subjects/fees vanish from
   * this page and every other picker site-wide, but stay restorable from
   * Settings → Trash. Nothing is destroyed here — permanent delete is a
   * separate, warned step on the Trash page. */
  const handleTrashClass = async (config: GradeSubjectFeeConfig) => {
    try {
      await trashGrade.mutateAsync(config.id);
      showToast("Class moved to Trash", `${config.grade} has been removed from every list. Restore it anytime from Settings → Trash.`);
    } catch (err) {
      reportError(err, "Unable to delete the class. Please try again.");
    }
  };

  return (
    <div>
      <SettingsTabs />
      <PageHeader
        title="Class Wise Subject and Fee Management"
        description={
          activeCampusName
            ? `Configure subjects and fee structures for each class of ${activeCampusName}. Every campus keeps its own classes, subjects, and fees.`
            : "Select a campus from the Topbar to configure its classes, subjects, and fee structures — every campus keeps its own."
        }
      />

      {!campusId ? (
        <EmptyState
          icon="building"
          title="No campus selected"
          description="Pick a campus from the Topbar switcher to manage that campus's classes, subjects, and fees. Each campus's configuration is independent."
        />
      ) : isLoading ? (
        /* Quick Add renders below once classes are loaded — it needs the
           class list to offer the picker. */
        <p className="px-6 py-14 text-center text-sm text-muted">Loading classes...</p>
      ) : configs.length === 0 ? (
        <EmptyState
          icon="book"
          title="No classes set up for this campus yet"
          description={`This campus's classes are added from the Classes page. Once a class exists here, its subjects and fee structure can be configured — starting from scratch, independent of every other campus.`}
        />
      ) : (
        <div className="space-y-4">
          <QuickAddPanel configs={orderedConfigs} onSaveSubject={quickSaveSubject} onSaveFee={quickSaveFee} busy={updateGrade.isPending} />
          <SubjectPlanPanel configs={orderedConfigs} onApplyPlan={quickApplyPlan} busy={updateGrade.isPending} />
          {orderedConfigs.map((config) => {
            const expanded = expandedId === config.id;
            const totalFee = config.feeStructure.reduce((sum, fee) => sum + fee.amount, 0);
            const gradeNumber = config.grade.replace(/[^0-9]/g, "");

            return (
              <Card key={config.id} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : config.id)}
                  className="flex w-full items-center justify-between px-6 py-5 text-left"
                >
                  <span className="flex items-center gap-4">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-base font-bold text-brand-700">
                      {gradeNumber}
                    </span>
                    <span>
                      <span className="block text-lg font-bold text-navy-900">{config.grade}</span>
                      <span className="block text-sm text-muted">
                        {config.subjects.length} Subjects &middot; Total Fee PKR {totalFee.toLocaleString()}
                      </span>
                    </span>
                  </span>
                  <Icon name={expanded ? "chevron-up" : "chevron-down"} size={18} className="shrink-0 text-slate-400" />
                </button>

                {expanded && (
                  <div className="border-t border-border px-6 pb-6 pt-5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold text-navy-900">Subjects</p>
                      <Button size="sm" onClick={() => setSubjectModal({ gradeId: config.id, subject: null })}>
                        <Icon name="plus" size={14} />
                        Add Subject
                      </Button>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {config.subjects.map((subject) => (
                        <div
                          key={subject.id}
                          className="flex items-center justify-between rounded-lg border border-border px-4 py-3"
                        >
                          <span className="flex items-center gap-3">
                            <span
                              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                                SUBJECT_ICON_TINTS[subject.icon] ?? "bg-slate-100 text-slate-600"
                              }`}
                            >
                              <Icon name={subject.icon as IconName} size={16} />
                            </span>
                            <span className="font-semibold text-navy-900">{subject.name}</span>
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSubjectModal({ gradeId: config.id, subject })}
                          >
                            <Icon name="pencil" size={13} />
                            Edit
                          </Button>
                        </div>
                      ))}
                      {config.subjects.length === 0 && (
                        <p className="text-sm text-muted sm:col-span-2">No subjects added for this class yet.</p>
                      )}
                    </div>

                    <div className="mt-6 flex items-center justify-between border-t border-border pt-5">
                      <p className="text-sm font-bold text-navy-900">Fee Structure</p>
                      <Button size="sm" onClick={() => setFeeModal({ gradeId: config.id, feeHead: null })}>
                        <Icon name="plus" size={14} />
                        Add Fee
                      </Button>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-critical/30 bg-critical/5 px-4 py-3">
                      <p className="text-xs text-critical">
                        Delete this class from everywhere — its subjects and fee setup go to the Trash and can be restored from Settings → Trash.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="shrink-0 text-critical hover:bg-critical/5"
                        onClick={() => setDeleteTarget(config)}
                      >
                        <Icon name="trash" size={13} />
                        Delete Class
                      </Button>
                    </div>
                    {config.feeStructure.length === 0 ? (
                      <p className="mt-3 text-sm text-muted">No fee heads added for this class yet.</p>
                    ) : (
                      <Table className="mt-3">
                        <THead>
                          <tr>
                            <Th>Fee Head</Th>
                            <Th>Amount</Th>
                            <Th className="text-right">Actions</Th>
                          </tr>
                        </THead>
                        <tbody>
                          {config.feeStructure.map((fee) => (
                            <Tr key={fee.id}>
                              <Td className="font-medium">{fee.label}</Td>
                              <Td>PKR {fee.amount.toLocaleString()}</Td>
                              <Td className="text-right">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setFeeModal({ gradeId: config.id, feeHead: fee })}
                                >
                                  <Icon name="pencil" size={13} />
                                  Edit
                                </Button>
                              </Td>
                            </Tr>
                          ))}
                        </tbody>
                      </Table>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <SubjectModal
        open={!!subjectModal}
        subject={subjectModal?.subject ?? null}
        onClose={() => setSubjectModal(null)}
        onSave={(subject) => subjectModal && saveSubject(subjectModal.gradeId, subject)}
        onRemove={(subject) => subjectModal && removeSubject(subjectModal.gradeId, subject)}
      />
      <FeeHeadModal
        open={!!feeModal}
        feeHead={feeModal?.feeHead ?? null}
        onClose={() => setFeeModal(null)}
        onSave={(feeHead) => feeModal && saveFeeHead(feeModal.gradeId, feeHead)}
        onRemove={(feeHead) => feeModal && removeFeeHead(feeModal.gradeId, feeHead)}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleTrashClass(deleteTarget)}
        title="Delete this class?"
        description={
          deleteTarget
            ? `${deleteTarget.grade} will disappear from Subjects & Fee, the Classes pickers, and every other list. Its setup is kept and can be restored from Settings → Trash. Students in its class sections are not affected.`
            : undefined
        }
        confirmLabel={trashGrade.isPending ? "Deleting..." : "Delete Class"}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
