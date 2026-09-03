import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { formatDisplayDate } from "@/lib/format";
import type { Transaction } from "@/lib/api/fees";
import type { Student } from "@/lib/types";

/** The official fee receipt card — school header, transaction meta, line
 * items, total, signature blocks. Shared by the admin, student, and parent
 * receipt pages so the print-styled markup (and the fields it depends on)
 * lives in exactly one place. `student` is optional — pass it when known
 * (for the Roll No line); the receipt still renders without it. */
export function FeeReceiptCard({ txn, student }: { txn: Transaction; student?: Student }) {
  const total = txn.items.reduce((sum, item) => sum + item.amount, 0);

  return (
    <Card className="mx-auto max-w-2xl overflow-hidden border-t-4 border-navy-900 print:max-w-none print:rounded-none print:border-t-0 print:shadow-none">
      <div className="flex items-start justify-between border-b border-border p-6">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <Icon name="cap" size={22} />
          </span>
          <div>
            <p className="text-lg font-extrabold text-navy-900">EWE School</p>
            <p className="text-sm text-muted">English With Experts, Main Campus</p>
          </div>
        </div>
        <Badge tone={txn.status === "Success" ? "info" : "critical"}>
          {txn.status === "Success" ? (txn.reversalOfTransactionId ? "Reversal Entry" : "Official Copy") : txn.status}
        </Badge>
      </div>

      <div className="grid grid-cols-2 gap-6 border-b border-border p-6 text-sm">
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Transaction ID</p>
          <p className="mt-1 font-bold text-navy-900">{txn.displayId}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold uppercase text-muted">Date of Issue</p>
          <p className="mt-1 font-bold text-navy-900">{formatDisplayDate(txn.date)}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 border-b border-border p-6 text-sm">
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Student Name</p>
          <p className="mt-1 font-semibold text-navy-900">{txn.studentName}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Roll No</p>
          <p className="mt-1 font-semibold text-navy-900">{student?.rollNo ?? "N/A"}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Payment Method</p>
          <p className="mt-1 font-semibold text-navy-900">{txn.method.replace("_", " ")}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase text-muted">Status</p>
          <p className="mt-1 font-semibold text-navy-900">{txn.status}</p>
        </div>
      </div>

      <div className="p-6">
        {txn.items.map((item, index) => (
          <div key={`${item.label}-${index}`} className="flex items-center justify-between border-b border-dashed border-border py-3 text-sm">
            <span className="text-navy-900">{item.label}</span>
            <span className="font-medium text-navy-900">PKR {item.amount.toFixed(2)}</span>
          </div>
        ))}
        <div className="mt-4 flex items-center justify-between">
          <span className="text-lg font-extrabold text-navy-900">Total Amount</span>
          <span className="text-lg font-extrabold text-navy-900">PKR {total.toFixed(2)}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 border-t border-border p-6 text-center text-xs text-muted">
        <div>
          <div className="mb-2 border-b border-border pb-6" />
          Cashier Signature
        </div>
        <div>
          <div className="mb-2 border-b border-border pb-6" />
          Authorized Administrator
        </div>
      </div>

      <p className="border-t border-border bg-slate-50 px-6 py-3 text-center text-xs text-muted">
        This is an electronically generated receipt and does not require a physical stamp.
      </p>
    </Card>
  );
}
