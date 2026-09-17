"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { MultiSegmentRing } from "@/components/ui/progress-ring";
import { RevenueBarChart } from "@/components/charts/fee-charts";
import { FeeStudentsTable } from "@/components/features/fee-students-table";
import { useFeeOverview, useCollectionTrend, useTransactions } from "@/lib/api/fees";
import { useFeeStatusBreakdown } from "@/lib/api/dashboard";
import { useSalaryRecords } from "@/lib/api/salaries";
import { formatDisplayDate } from "@/lib/format";
import { useActiveCampusFilter } from "@/lib/session";

const STATUS_COLOR: Record<string, string> = {
  Paid: "var(--color-good)",
  Pending: "var(--color-warning)",
  Overdue: "var(--color-critical)",
};

export default function FeeManagementPage() {
  const [view, setView] = useState("overview");
  const campusId = useActiveCampusFilter();
  const { data: overview, isLoading } = useFeeOverview(campusId);
  const { data: revenueTrend = [] } = useCollectionTrend(campusId);
  const { data: feeStatus = [] } = useFeeStatusBreakdown(campusId);
  const { data: paidSalaries = [] } = useSalaryRecords({ status: "PAID", campusId });
  const { data: transactions = [] } = useTransactions({ campusId });

  const salaryExpenses = paidSalaries.reduce((sum, r) => sum + r.amount, 0);
  const paidPct = feeStatus.find((s) => s.label === "Paid")?.value ?? 0;
  const segments = feeStatus.map((s) => ({ value: s.value, color: STATUS_COLOR[s.label] ?? "var(--color-neutral)" }));
  const recentTransactions = transactions.slice(0, 8);

  return (
    <div>
      <PageHeader
        title="Fee Collection"
        description="Overview of institutional revenue, pending dues, and financial health"
      />

      {/* Full-width, responsive section switcher — stretches across the
       * content column instead of huddling in a small pill card. */}
      <div className="mb-5 flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Fee sections">
        <button
          type="button"
          onClick={() => setView("overview")}
          aria-pressed={view === "overview"}
          className={`flex flex-1 items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold ${
            view === "overview" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"
          }`}
        >
          <Icon name="bar-chart" size={15} />
          Fee Overview
        </button>
        <button
          type="button"
          onClick={() => setView("students")}
          aria-pressed={view === "students"}
          className={`flex flex-1 items-center justify-center gap-2 border-l border-border px-4 py-2.5 text-sm font-semibold ${
            view === "students" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"
          }`}
        >
          <Icon name="users" size={15} />
          Students
        </button>
      </div>

      {view === "overview" ? (
        isLoading || !overview ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading fee overview...</p>
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Total Monthly Revenue" value={`PKR ${overview.totalMonthlyRevenue.toLocaleString()}`} />
              <StatCard label="Pending Fees" value={`PKR ${overview.pendingFees.toLocaleString()}`} />
              <StatCard label="Today's Collection" value={`PKR ${overview.todaysCollection.toLocaleString()}`} helper={`${overview.todaysTransactionCount} transactions today`} />
              <StatCard label="Salary Expenses" value={`PKR ${salaryExpenses.toLocaleString()}`} helper="Paid to date" />
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
              <Card>
                <CardHeader>
                  <CardTitle>Fee Collection Trends</CardTitle>
                  <p className="text-sm text-muted">Month over month revenue, last 6 months</p>
                </CardHeader>
                <CardBody>
                  <RevenueBarChart data={revenueTrend} />
                </CardBody>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Payment Status</CardTitle>
                  <p className="text-sm text-muted">Current term distribution</p>
                </CardHeader>
                <CardBody className="flex flex-col items-center">
                  <MultiSegmentRing segments={segments} centerLabel={`${paidPct}%`} centerSublabel="Paid" />
                  <div className="mt-5 w-full space-y-2">
                    {feeStatus.map((seg) => (
                      <div key={seg.label} className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 font-medium text-navy-900">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: STATUS_COLOR[seg.label] }} />
                          {seg.label}
                        </span>
                        <span className="font-bold text-navy-900">{seg.value}%</span>
                      </div>
                    ))}
                  </div>
                </CardBody>
              </Card>
            </div>

            <Card className="mt-5">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Recent Transactions</CardTitle>
                <button onClick={() => setView("students")} className="text-sm font-semibold text-brand-600">
                  View All
                </button>
              </CardHeader>
              {recentTransactions.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-muted">No transactions recorded yet.</p>
              ) : (
                <Table>
                  <THead>
                    <tr>
                      <Th>Student Name</Th>
                      <Th>Amount</Th>
                      <Th>Date</Th>
                      <Th>Method</Th>
                      <Th>Status</Th>
                      <Th className="text-right">Action</Th>
                    </tr>
                  </THead>
                  <tbody>
                    {recentTransactions.map((txn) => (
                      <Tr key={txn.id}>
                        <Td>
                          <Link href={`/super-admin/students/${txn.studentId}`} className="flex items-center gap-3 hover:text-brand-600">
                            <Avatar seed={txn.studentName} size={30} />
                            <span className="font-semibold">{txn.studentName}</span>
                          </Link>
                        </Td>
                        <Td className="font-semibold">PKR {txn.amount.toLocaleString()}</Td>
                        <Td className="text-muted">{formatDisplayDate(txn.date)}</Td>
                        <Td className="text-muted">{txn.method.replace("_", " ")}</Td>
                        <Td>
                          <Badge tone={feeStatusTone(txn.status)}>{txn.status}</Badge>
                        </Td>
                        <Td className="text-right">
                          <Link href={`/super-admin/fee/${txn.id}`} className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                            View Receipt
                          </Link>
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </>
        )
      ) : (
        <FeeStudentsTable />
      )}
    </div>
  );
}
