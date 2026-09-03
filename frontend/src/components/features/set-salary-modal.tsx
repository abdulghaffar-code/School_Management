"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useUpdateTeacher } from "@/lib/api/teachers";
import { ApiError } from "@/lib/api-client";
import type { SalaryOverviewRow } from "@/lib/api/salaries";

export function SetSalaryModal({
  row,
  onClose,
  onSaved,
}: {
  row: SalaryOverviewRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const updateTeacher = useUpdateTeacher();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (row) {
      setAmount(String(row.amount));
      setError("");
    }
  }, [row]);

  if (!row) return null;

  const handleSave = async () => {
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    setError("");
    try {
      await updateTeacher.mutateAsync({ id: row.teacherId, input: { salaryAmount: numericAmount } });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to update the salary. Please try again.");
    }
  };

  return (
    <Modal
      open={!!row}
      onClose={onClose}
      title="Assign Monthly Salary"
      description={`${row.teacherName}, ${row.employeeId}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={updateTeacher.isPending}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={updateTeacher.isPending}>
            <Icon name="save" size={15} />
            {updateTeacher.isPending ? "Saving..." : "Save Salary"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="rounded-lg border border-border bg-slate-50 px-4 py-3">
          <p className="text-xs text-muted">Previous Salary</p>
          <p className="text-base font-bold text-navy-900">PKR {row.amount.toFixed(2)}</p>
        </div>
        <Field label="New Monthly Salary Amount" required>
          <Input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted">
          This sets {row.teacherName}&rsquo;s standard monthly salary going forward. It won&rsquo;t change the amount
          already generated for {row.periodMonth}/{row.periodYear} if that record isn&rsquo;t paid yet — payroll
          periods are snapshotted once created, never silently rewritten.
        </p>
        {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
      </div>
    </Modal>
  );
}
