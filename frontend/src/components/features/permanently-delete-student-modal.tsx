"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useDeletionSummary, useDeleteStudentPermanently } from "@/lib/api/students";
import { ApiError } from "@/lib/api-client";
import type { Student } from "@/lib/types";

/** Super-Admin-only, irreversible: erases the student's profile plus every
 * fee transaction/invoice and attendance record tied to them (see
 * permanentlyDeleteStudent in student.service.js). Only ever offered for a
 * student who has already left active enrollment — this is cleanup for old
 * records, not a shortcut around the normal Archive action. Requires
 * typing the student's exact name before the button enables, on top of the
 * usual confirm click — this is the one place in the app that deletes
 * financial history, so it gets more friction than a plain ConfirmDialog. */
export function PermanentlyDeleteStudentModal({
  open,
  student,
  onClose,
  onDeleted,
}: {
  open: boolean;
  student: Student | null;
  onClose: () => void;
  onDeleted: (name: string) => void;
}) {
  const { data: summary, isLoading } = useDeletionSummary(open ? student?.id ?? null : null);
  const deleteStudent = useDeleteStudentPermanently();
  const [confirmName, setConfirmName] = useState("");
  const [error, setError] = useState("");

  if (!open || !student) return null;

  const nameMatches = confirmName.trim().length > 0 && confirmName.trim().toLowerCase() === student.name.trim().toLowerCase();

  const handleClose = () => {
    setConfirmName("");
    setError("");
    onClose();
  };

  const handleConfirm = async () => {
    if (!nameMatches) return;
    setError("");
    try {
      await deleteStudent.mutateAsync(student.id);
      onDeleted(student.name);
      handleClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to delete this student. Please try again.");
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Permanently Delete Student"
      description={`This cannot be undone. Everything below tied to ${student.name} will be erased.`}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirm} disabled={!nameMatches || deleteStudent.isPending}>
            <Icon name="trash" size={15} />
            {deleteStudent.isPending ? "Deleting..." : "Delete Permanently"}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3 rounded-lg bg-critical/5 p-4">
        <Icon name="alert-triangle" size={18} className="mt-0.5 shrink-0 text-critical" />
        <div className="text-sm text-navy-900">
          {isLoading || !summary ? (
            <p>Loading what will be deleted...</p>
          ) : (
            <ul className="list-disc space-y-1 pl-4">
              <li>The student profile ({summary.displayId}, currently {summary.status.toLowerCase()})</li>
              <li>
                {summary.feeTransactionCount} fee transaction{summary.feeTransactionCount === 1 ? "" : "s"}
                {summary.feeTransactionCount > 0 ? ` totaling PKR ${summary.feeTransactionTotal.toLocaleString()}` : ""}
              </li>
              <li>
                {summary.attendanceRecordCount} attendance record{summary.attendanceRecordCount === 1 ? "" : "s"}
              </li>
              <li>
                {summary.fileCount} file{summary.fileCount === 1 ? "" : "s"} on record
              </li>
              {summary.hasLoginAccount && <li>Their portal login stays suspended and unlinked (not deleted)</li>}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-4">
        <Field label={`Type "${student.name}" to confirm`} required>
          <Input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} placeholder={student.name} autoComplete="off" />
        </Field>
        {error && <p className="mt-1.5 text-sm text-critical">{error}</p>}
      </div>
    </Modal>
  );
}
