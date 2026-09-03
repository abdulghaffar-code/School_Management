"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import type { FeeHead, Student } from "@/lib/types";

interface EditableFeeHead extends FeeHead {
  key: string;
}

function toEditable(list: FeeHead[]): EditableFeeHead[] {
  return list.map((fee, index) => ({ ...fee, key: `${fee.id}-${index}` }));
}

/** Lets an admin manually configure exactly which fee heads apply to a
 * specific student and at what amount, since not every student pays full
 * tuition or is enrolled in every part of the school. Starts from the
 * student's grade default (or their existing custom setup) and can be
 * freely edited, added to, or reset. */
export function StudentFeeSetupModal({
  open,
  student,
  gradeDefaultFeeStructure,
  onClose,
  onSave,
}: {
  open: boolean;
  student: Student | null;
  gradeDefaultFeeStructure: FeeHead[];
  onClose: () => void;
  onSave: (feeStructure: FeeHead[]) => void;
}) {
  const [rows, setRows] = useState<EditableFeeHead[]>([]);

  useEffect(() => {
    if (open && student) {
      const source = student.customFeeStructure?.length ? student.customFeeStructure : gradeDefaultFeeStructure;
      setRows(toEditable(source));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, student]);

  if (!student) return null;

  const updateRow = (key: string, patch: Partial<EditableFeeHead>) => {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeRow = (key: string) => {
    setRows((prev) => prev.filter((row) => row.key !== key));
  };

  const addRow = () => {
    setRows((prev) => [...prev, { id: `custom-${Date.now().toString(36)}`, key: `custom-${Date.now().toString(36)}`, label: "", amount: 0 }]);
  };

  const resetToGradeDefault = () => {
    setRows(toEditable(gradeDefaultFeeStructure));
  };

  const total = rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);

  const handleSave = () => {
    const cleaned = rows.filter((row) => row.label.trim()).map(({ key, ...fee }) => ({ ...fee, label: fee.label.trim() }));
    onSave(cleaned);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Manual Fee Setup"
      description={`Configure exactly which fees apply to ${student.name} and at what amount.`}
      footer={
        <>
          <Button variant="outline" onClick={resetToGradeDefault}>
            <Icon name="refresh" size={15} />
            Reset to Grade Default
          </Button>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave}>
            <Icon name="save" size={15} />
            Save Fee Setup
          </Button>
        </>
      }
    >
      <div className="rounded-lg border border-dashed border-border bg-slate-50 px-4 py-3 text-sm text-muted">
        Not every student pays full tuition or takes every part of the school program. Remove fee heads that do not
        apply, adjust amounts, or add a custom fee just for {student.name}.
      </div>

      <div className="mt-5 space-y-3">
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[1fr_140px_auto] items-end gap-3">
            <Field label="Fee Head">
              <Input
                placeholder="e.g. Tuition Fee"
                value={row.label}
                onChange={(e) => updateRow(row.key, { label: e.target.value })}
              />
            </Field>
            <Field label="Amount">
              <Input
                type="number"
                value={row.amount}
                onChange={(e) => updateRow(row.key, { amount: Number(e.target.value) || 0 })}
              />
            </Field>
            <button
              type="button"
              aria-label={`Remove ${row.label || "fee head"}`}
              onClick={() => removeRow(row.key)}
              className="mb-0.5 rounded-lg p-2.5 text-slate-400 hover:bg-critical-bg hover:text-critical"
            >
              <Icon name="trash" size={16} />
            </button>
          </div>
        ))}
        {rows.length === 0 && (
          <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
            No fee heads configured. This student will not be billed unless you add one.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={addRow}
        className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700"
      >
        <Icon name="plus" size={14} />
        Add Fee Head
      </button>

      <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
        <span className="text-sm font-semibold text-navy-900">Total</span>
        <span className="text-lg font-bold text-navy-900">PKR {total.toLocaleString()}</span>
      </div>
    </Modal>
  );
}
