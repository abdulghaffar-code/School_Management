"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useCampuses } from "@/lib/api/campuses";
import { useClassSections } from "@/lib/api/classSections";
import { useTransferStudentCampus } from "@/lib/api/students";
import { ApiError } from "@/lib/api-client";
import type { Student } from "@/lib/types";

export function TransferStudentCampusModal({
  open,
  student,
  onClose,
  onTransferred,
}: {
  open: boolean;
  student: Student | null;
  onClose: () => void;
  onTransferred: (campusName: string) => void;
}) {
  const { data: campuses = [] } = useCampuses();
  const transferStudent = useTransferStudentCampus();
  const [targetCampusId, setTargetCampusId] = useState("");
  const [targetClassSectionId, setTargetClassSectionId] = useState("");
  const [error, setError] = useState("");

  const { data: targetSections = [] } = useClassSections({ campusId: targetCampusId || undefined });

  useEffect(() => {
    if (open) {
      setTargetCampusId("");
      setTargetClassSectionId("");
      setError("");
    }
  }, [open]);

  useEffect(() => {
    setTargetClassSectionId("");
  }, [targetCampusId]);

  if (!student) return null;

  const availableCampuses = campuses.filter((c) => c.status === "Active" && c.id !== student.campusId);
  const selectedCampus = campuses.find((c) => c.id === targetCampusId);

  const handleTransfer = async () => {
    setError("");
    if (!targetCampusId) {
      setError("Select a target campus.");
      return;
    }
    if (!targetClassSectionId) {
      setError("Select a target class section.");
      return;
    }
    try {
      await transferStudent.mutateAsync({ id: student.id, targetCampusId, targetClassSectionId });
      onTransferred(selectedCampus?.name ?? "the new campus");
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to transfer this student. Please try again.");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transfer Campus"
      description={`Move ${student.name} to a different campus.`}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={transferStudent.isPending}>
            Cancel
          </Button>
          <Button onClick={handleTransfer} disabled={transferStudent.isPending}>
            <Icon name="building" size={15} />
            {transferStudent.isPending ? "Transferring..." : "Confirm Transfer"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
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
        <Field label="Target Class Section" required>
          <Select value={targetClassSectionId} onChange={(e) => setTargetClassSectionId(e.target.value)} disabled={!targetCampusId}>
            <option value="">{targetCampusId ? "Select a class section" : "Select a campus first"}</option>
            {targetSections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.grade}, Section {s.section}
              </option>
            ))}
          </Select>
        </Field>
        <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted">
          {student.name}&rsquo;s ID and roll number stay the same. Fee and attendance history from before the move stays tied to the old campus
          as historical record.
        </p>
        {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
      </div>
    </Modal>
  );
}
