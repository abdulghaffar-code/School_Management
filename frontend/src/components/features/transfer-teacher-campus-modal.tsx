"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useCampuses } from "@/lib/api/campuses";
import { useClassSections } from "@/lib/api/classSections";
import { useTransferTeacherCampus } from "@/lib/api/teachers";
import { ApiError } from "@/lib/api-client";
import type { Teacher } from "@/lib/types";

export function TransferTeacherCampusModal({
  open,
  teacher,
  onClose,
  onTransferred,
}: {
  open: boolean;
  teacher: Teacher | null;
  onClose: () => void;
  onTransferred: (campusName: string) => void;
}) {
  const { data: campuses = [] } = useCampuses();
  const { data: currentCampusSections = [] } = useClassSections({ campusId: teacher?.campusId });
  const transferTeacher = useTransferTeacherCampus();
  const [targetCampusId, setTargetCampusId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setTargetCampusId("");
      setError("");
    }
  }, [open]);

  if (!teacher) return null;

  const availableCampuses = campuses.filter((c) => c.status === "Active" && c.id !== teacher.campusId);
  const selectedCampus = campuses.find((c) => c.id === targetCampusId);
  const currentCampus = campuses.find((c) => c.id === teacher.campusId);
  const isPrincipal = currentCampus?.principalId === teacher.id;
  const homeroomSections = currentCampusSections.filter((s) => s.teacherId === teacher.id);
  const hasConflict = isPrincipal || homeroomSections.length > 0;

  const handleTransfer = async () => {
    setError("");
    if (!targetCampusId) {
      setError("Select a target campus.");
      return;
    }
    try {
      await transferTeacher.mutateAsync({ id: teacher.id, targetCampusId });
      onTransferred(selectedCampus?.name ?? "the new campus");
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to transfer this teacher. Please try again.");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transfer Campus"
      description={`Move ${teacher.name} to a different campus.`}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={transferTeacher.isPending}>
            Cancel
          </Button>
          <Button onClick={handleTransfer} disabled={transferTeacher.isPending || hasConflict}>
            <Icon name="building" size={15} />
            {transferTeacher.isPending ? "Transferring..." : "Confirm Transfer"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        {hasConflict && (
          <div className="rounded-lg border border-dashed border-critical/40 bg-critical/5 px-3 py-2.5 text-sm text-critical">
            <p className="font-semibold">Reassign these first:</p>
            <ul className="mt-1 list-disc pl-4">
              {isPrincipal && currentCampus && <li>Principal of {currentCampus.name}</li>}
              {homeroomSections.map((s) => (
                <li key={s.id}>
                  Homeroom teacher for {s.grade}, Section {s.section}
                </li>
              ))}
            </ul>
          </div>
        )}
        <Field label="Target Campus" required>
          <Select value={targetCampusId} onChange={(e) => setTargetCampusId(e.target.value)}>
            <option value="">Select a campus</option>
            {availableCampuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted">
          {teacher.name}&rsquo;s employee ID and salary history stay unchanged — only their campus (and weekly period schedule there) change.
        </p>
        {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
      </div>
    </Modal>
  );
}
