"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useEffectiveFee } from "@/lib/api/students";
import { useRecordPayment } from "@/lib/api/fees";
import { ApiError } from "@/lib/api-client";
import type { Student } from "@/lib/types";

const METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CARD", label: "Card" },
  { value: "ONLINE", label: "Online" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
];

export function CollectFeeModal({
  student,
  onClose,
  onCollected,
  title = "Collect Fee Payment",
  actionLabel = "Confirm Payment",
}: {
  student: Student | null;
  onClose: () => void;
  onCollected: () => void;
  title?: string;
  actionLabel?: string;
}) {
  const { data: effectiveFee } = useEffectiveFee(student?.id ?? null);
  const recordPayment = useRecordPayment();
  const [method, setMethod] = useState("CASH");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");

  // Defaults the amount field to this month's standard fee — the admin can
  // freely edit it (a partial payment, an advance, or clearing multiple
  // months at once are all legitimate; the server applies whatever amount
  // is sent against the student's oldest open invoices first).
  useEffect(() => {
    if (effectiveFee) setAmount(String(effectiveFee.total));
  }, [effectiveFee]);

  if (!student) return null;

  // A grade with zero fee heads configured means there's genuinely nothing
  // to collect — surface that clearly and up front rather than letting the
  // admin submit a pre-filled "0" and only then see a small validation
  // message explaining why nothing happened.
  const noFeeConfigured = !!effectiveFee && effectiveFee.feeStructure.length === 0;

  const handleConfirm = async () => {
    setError("");
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    try {
      await recordPayment.mutateAsync({ studentId: student.id, amount: numericAmount, method });
      onCollected();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to record this payment. Please try again.");
    }
  };

  return (
    <Modal
      open={!!student}
      onClose={onClose}
      title={title}
      description={student ? `${student.name}, ${student.rollNo}` : undefined}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={recordPayment.isPending || noFeeConfigured}>
            <Icon name="wallet" size={15} />
            {recordPayment.isPending ? "Recording..." : actionLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {noFeeConfigured && (
          <div className="rounded-lg border border-dashed border-border px-4 py-4 text-sm text-muted">
            <p>{student.name}&rsquo;s grade has no fee heads configured, so there is nothing to collect yet.</p>
            <Link
              href="/super-admin/settings/subjects-fee"
              className="mt-2 inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-700"
            >
              <Icon name="settings" size={14} />
              Go configure this grade&apos;s fee structure
            </Link>
          </div>
        )}
        {effectiveFee && effectiveFee.feeStructure.length > 0 && (
          <div className="rounded-lg border border-border">
            {effectiveFee.feeStructure.map((item, index) => (
              <div key={item.id} className={`flex items-center justify-between px-4 py-3 text-sm ${index > 0 ? "border-t border-dashed border-border" : ""}`}>
                <span className="text-navy-900">{item.label}</span>
                <span className="font-medium text-navy-900">PKR {item.amount.toFixed(2)}</span>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-border bg-brand-50 px-4 py-3">
              <span className="text-base font-bold text-navy-900">This Month&rsquo;s Standard Fee</span>
              <span className="text-base font-bold text-navy-900">PKR {effectiveFee.total.toFixed(2)}</span>
            </div>
          </div>
        )}

        <Field label="Amount to Collect" required hint="Adjust for a partial payment, an advance, or clearing more than one month.">
          <Input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>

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
