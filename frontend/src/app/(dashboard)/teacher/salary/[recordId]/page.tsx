"use client";

import { use } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { printCurrentPage } from "@/lib/export";
import { useMySalaryRecord } from "@/lib/api/salaries";

export default function TeacherSalaryReceiptPage({ params }: { params: Promise<{ recordId: string }> }) {
  const { recordId } = use(params);
  const { data: record, isLoading } = useMySalaryRecord(recordId);

  if (isLoading) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading receipt...</p>;
  }

  if (!record) {
    return (
      <div>
        <PageHeader title="Receipt not found" description="This salary record does not exist." />
        <EmptyState
          icon="landmark"
          title="No matching salary record"
          action={
            <Link href="/teacher/salary">
              <Button>Back to My Salary</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Salary Receipt"
        description="Official salary payment receipt for your records."
        showBack
        actions={
          <>
            <Button variant="outline" onClick={printCurrentPage}>
              <Icon name="printer" size={15} />
              Print Receipt
            </Button>
            <Button onClick={printCurrentPage}>
              <Icon name="download" size={15} />
              Download PDF
            </Button>
          </>
        }
      />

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
          <Badge tone={feeStatusTone(record.status)}>{record.status}</Badge>
        </div>

        <div className="grid grid-cols-2 gap-6 border-b border-border p-6 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Employee Name</p>
            <p className="mt-1 font-bold text-navy-900">{record.teacherName}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase text-muted">Employee ID</p>
            <p className="mt-1 font-bold text-navy-900">{record.employeeId}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 border-b border-border p-6 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Pay Period</p>
            <p className="mt-1 font-semibold text-navy-900">{record.periodLabel}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Paid On</p>
            <p className="mt-1 font-semibold text-navy-900">{record.paidOn ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Payment Method</p>
            <p className="mt-1 font-semibold text-navy-900">{record.method ? record.method.replace("_", " ") : "—"}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted">Status</p>
            <p className="mt-1 font-semibold text-navy-900">{record.status}</p>
          </div>
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between border-b border-dashed border-border py-3 text-sm">
            <span className="text-navy-900">Monthly Salary</span>
            <span className="font-medium text-navy-900">PKR {record.amount.toFixed(2)}</span>
          </div>
          <div className="flex items-center justify-between border-b border-dashed border-border py-3 text-sm">
            <span className="text-navy-900">Amount Paid</span>
            <span className="font-medium text-navy-900">PKR {record.paidAmount.toFixed(2)}</span>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-lg font-extrabold text-navy-900">Total Amount</span>
            <span className="text-lg font-extrabold text-navy-900">PKR {record.paidAmount.toFixed(2)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 border-t border-border p-6 text-center text-xs text-muted">
          <div>
            <div className="mb-2 border-b border-border pb-6" />
            Employee Signature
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
    </div>
  );
}
