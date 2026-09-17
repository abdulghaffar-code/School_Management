"use client";

import { use } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { useStudent } from "@/lib/api/students";
import { useStudentTransactions } from "@/lib/api/fees";
import { formatDisplayDate } from "@/lib/format";

/** The student's complete fee payment trail — every recorded transaction
 * (receipt number, amount, method, date, status, and which months the
 * money was applied to), plus totals. Lives on its own page so the
 * profile's Fee tab stays focused on the month-by-month ledger. */
export default function StudentFeeHistoryPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = use(params);
  const { data: student } = useStudent(studentId);
  const { data: transactions = [] } = useStudentTransactions(studentId);

  const totalPaid = transactions.filter((t) => t.status === "Success").reduce((sum, t) => sum + t.amount, 0);
  const thisMonth = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <div>
      <PageHeader
        breadcrumb={
          <span className="flex items-center gap-1.5">
            <Link href="/super-admin/students" className="hover:text-brand-600">
              Students
            </Link>
            <Icon name="chevron-right" size={13} />
            <Link href={`/super-admin/students/${studentId}`} className="hover:text-brand-600">
              {student?.name ?? "Student"}
            </Link>
            <Icon name="chevron-right" size={13} />
            <span className="font-semibold text-navy-900">Payment History</span>
          </span>
        }
        title="Fee Payment History"
        description={student ? `Every recorded payment for ${student.name}, newest first.` : undefined}
        showBack
        actions={
          <Link href={`/super-admin/students/${studentId}?tab=fee`}>
            <Button variant="outline">
              <Icon name="arrow-left" size={15} />
              Back to Profile
            </Button>
          </Link>
        }
      />

      <div className="grid gap-5 sm:grid-cols-3">
        <StatCard label="Total Paid (all time)" value={`PKR ${totalPaid.toLocaleString()}`} icon="wallet" iconTone="good" />
        <StatCard label="Payments Recorded" value={transactions.length.toString()} icon="clipboard" />
        <StatCard label="Latest Payment" value={transactions[0] ? formatDisplayDate(transactions[0].date) : "—"} icon="calendar-check" />
      </div>

      <Card className="mt-5">
        {transactions.length === 0 ? (
          <EmptyState
            icon="wallet"
            title="No payments recorded yet"
            description={`When a fee payment is collected for ${student?.name ?? "this student"}, it will appear here with its receipt.`}
          />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Receipt</Th>
                <Th>Amount</Th>
                <Th>Date</Th>
                <Th>Method</Th>
                <Th>Status</Th>
                <Th className="text-right">Applied To</Th>
              </tr>
            </THead>
            <tbody>
              {transactions.map((txn) => (
                <Tr key={txn.id}>
                  <Td className="font-mono text-xs font-medium">{txn.displayId}</Td>
                  <Td className="font-semibold">PKR {txn.amount.toLocaleString()}</Td>
                  <Td className="text-muted">{formatDisplayDate(txn.date)}</Td>
                  <Td className="text-muted">{txn.method.replace("_", " ")}</Td>
                  <Td>
                    <Badge tone={feeStatusTone(txn.status === "Success" ? "Paid" : "Pending")}>{txn.status}</Badge>
                  </Td>
                  <Td className="text-right text-muted">{txn.items.map((item) => item.label).join(", ") || "—"}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        <p className="border-t border-border px-6 py-4 text-xs text-muted">
          Totals include successful payments only. Current month: {thisMonth}.
        </p>
      </Card>
    </div>
  );
}
