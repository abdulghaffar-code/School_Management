"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { usePaySalary } from "@/lib/api/salaries";
import { ApiError } from "@/lib/api-client";
import type { SalaryOverviewRow } from "@/lib/api/salaries";

const METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CARD", label: "Card" },
  { value: "ONLINE", label: "Online" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
];

export function PaySalaryModal({
  row,
  onClose,
  onPaid,
}: {
  row: SalaryOverviewRow | null;
  onClose: () => void;
  onPaid: () => void;
}) {
  const paySalary = usePaySalary();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [error, setError] = useState("");

  useEffect(() => {
    if (row) {
      setAmount(String(row.remainingAmount));
      setMethod("CASH");
      setError("");
    }
  }, [row]);

  if (!row) return null;

  const numericAmount = Number(amount);
  const isPartial = numericAmount > 0 && numericAmount < row.remainingAmount;

  const handleConfirm = async () => {
    setError("");
    if (!numericAmount || numericAmount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (numericAmount > row.remainingAmount + 0.01) {
      setError(`This would overpay the record — only PKR ${row.remainingAmount.toFixed(2)} remains.`);
      return;
    }
    try {
      await paySalary.mutateAsync({ recordId: row.recordId, amount: numericAmount, method });
      onPaid();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to record this disbursement. Please try again.");
    }
  };

  return (
    <Modal
      open={!!row}
      onClose={onClose}
      title="Pay Teacher Salary"
      description={`${row.teacherName}, ${row.employeeId}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={paySalary.isPending}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={paySalary.isPending}>
            <Icon name="wallet" size={15} />
            {paySalary.isPending ? "Processing..." : "Confirm Payment"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-border px-4 py-3">
            <p className="text-xs text-muted">Monthly Salary</p>
            <p className="text-base font-bold text-navy-900">PKR {row.amount.toFixed(2)}</p>
          </div>
          <div className="rounded-lg border border-border bg-brand-50 px-4 py-3">
            <p className="text-xs text-muted">Remaining Balance (This Month)</p>
            <p className="text-base font-bold text-navy-900">PKR {row.remainingAmount.toFixed(2)}</p>
          </div>
          <div className="col-span-2 rounded-lg border border-dashed border-critical/40 bg-critical/5 px-4 py-3">
            <p className="text-xs text-muted">Total Owed (All Months)</p>
            <p className="text-base font-bold text-critical">PKR {row.totalOwed.toFixed(2)}</p>
          </div>
        </div>

        <Field label="Amount to Pay" required hint="Pay in full, or enter a smaller amount to record a partial payment — the rest stays pending.">
          <Input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>

        {isPartial && (
          <p className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted">
            This is a partial payment. PKR {(row.remainingAmount - numericAmount).toFixed(2)} will remain pending after this disbursement.
          </p>
        )}

        <Field label="Payment Method">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </Field>

        {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
      </div>
    </Modal>
  );
}
