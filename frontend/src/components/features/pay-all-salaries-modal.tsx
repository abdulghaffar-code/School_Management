"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { usePayAllSalaries, type PayAllSummary, type SalaryOverviewRow } from "@/lib/api/salaries";
import { ApiError } from "@/lib/api-client";

const METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CARD", label: "Card" },
  { value: "ONLINE", label: "Online" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
];

/** Confirmation + result modal for the bulk "Pay All Salaries" action.
 * Preview: how many teachers are pending and the exact total that will
 * be disbursed. Result: what actually happened (paid / skipped / total),
 * since records can change between preview and confirm. */
export function PayAllSalariesModal({
  open,
  rows,
  onClose,
  onPaid,
}: {
  open: boolean;
  rows: SalaryOverviewRow[];
  onClose: () => void;
  onPaid: () => void;
}) {
  const payAll = usePayAllSalaries();
  const [method, setMethod] = useState("CASH");
  const [error, setError] = useState("");
  const [result, setResult] = useState<PayAllSummary | null>(null);

  const pending = useMemo(() => rows.filter((r) => r.remainingAmount > 0), [rows]);
  const total = pending.reduce((sum, r) => sum + r.remainingAmount, 0);

  if (!open) return null;

  const handleConfirm = async () => {
    setError("");
    try {
      const summary = await payAll.mutateAsync({ method });
      setResult(summary);
      onPaid();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    }
  };

  const handleClose = () => {
    if (payAll.isPending) return;
    setResult(null);
    setError("");
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose} title="Pay All Salaries">
      {result ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-good-bg p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-good text-white">
              <Icon name="check-circle" size={18} />
            </span>
            <div>
              <p className="text-sm font-bold text-good">Bulk payment complete</p>
              <p className="mt-0.5 text-xs text-muted">
                {result.paidCount > 0
                  ? `${result.paidCount} salary record${result.paidCount === 1 ? "" : "s"} paid via ${result.method.replace("_", " ")}.`
                  : "Nothing left to pay — every record was already settled."}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-good-bg px-4 py-3">
              <p className="text-xs font-semibold text-good">Paid</p>
              <p className="mt-0.5 text-2xl font-extrabold text-good">{result.paidCount}</p>
            </div>
            <div className="rounded-xl bg-slate-100 px-4 py-3">
              <p className="text-xs font-semibold text-slate-500">Skipped</p>
              <p className="mt-0.5 text-2xl font-extrabold text-navy-900">{result.skippedCount}</p>
            </div>
            <div className="rounded-xl border border-border px-4 py-3">
              <p className="text-xs font-semibold text-muted">Total Disbursed</p>
              <p className="mt-0.5 text-2xl font-extrabold text-navy-900">PKR {result.totalAmount.toLocaleString()}</p>
            </div>
          </div>
          <p className="text-xs text-muted">
            Every payment is recorded individually — see each teacher&apos;s salary history for the receipt details.
          </p>
          <div className="flex justify-end">
            <Button onClick={handleClose}>Done</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            This pays every teacher&apos;s <span className="font-semibold text-navy-900">current-month remaining balance</span> in one go.
            Records already fully paid are skipped; partial payments are topped up to full.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border px-4 py-3">
              <p className="text-xs font-semibold text-muted">Teachers to Pay</p>
              <p className="mt-0.5 text-2xl font-extrabold text-navy-900">{pending.length}</p>
            </div>
            <div className="rounded-xl bg-brand-50 px-4 py-3">
              <p className="text-xs font-semibold text-brand-700">Total Amount</p>
              <p className="mt-0.5 text-2xl font-extrabold text-brand-700">PKR {total.toLocaleString()}</p>
            </div>
          </div>

          <Field label="Payment Method (applied to all)">
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>

          {pending.length === 0 && (
            <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-muted">
              No pending salaries this month — everyone has been paid already.
            </p>
          )}

          {error && <p className="text-sm font-medium text-critical">{error}</p>}

          <div className="flex items-center justify-between border-t border-border pt-4">
            <p className="text-xs text-muted">Ek transaction — ya poora hoga, ya kuch nahi.</p>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={handleClose} disabled={payAll.isPending}>
                Cancel
              </Button>
              <Button onClick={handleConfirm} disabled={payAll.isPending || pending.length === 0}>
                <Icon name="wallet" size={15} />
                {payAll.isPending ? "Paying..." : `Pay ${pending.length} Teacher${pending.length === 1 ? "" : "s"}`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
