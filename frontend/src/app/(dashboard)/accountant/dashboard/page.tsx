"use client";

import { PageHeader } from "@/components/layout/app-shell";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { MultiSegmentRing } from "@/components/ui/progress-ring";
import { RevenueBarChart } from "@/components/charts/fee-charts";
import { useDashboardOverview, useFeeStatusBreakdown } from "@/lib/api/dashboard";
import { useSalaryRecords } from "@/lib/api/salaries";

const STATUS_COLOR: Record<string, string> = {
  Paid: "var(--color-good)",
  Pending: "var(--color-warning)",
  Overdue: "var(--color-critical)",
};

export default function AccountantDashboardPage() {
  const { data: overview, isLoading } = useDashboardOverview();
  const { data: feeStatus = [] } = useFeeStatusBreakdown();
  const { data: paidSalaries = [] } = useSalaryRecords({ status: "PAID" });

  if (isLoading || !overview) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading dashboard...</p>;
  }

  const salaryExpenses = paidSalaries.reduce((sum, r) => sum + r.amount, 0);
  const paidPct = feeStatus.find((s) => s.label === "Paid")?.value ?? 0;
  const segments = feeStatus.map((s) => ({ value: s.value, color: STATUS_COLOR[s.label] ?? "var(--color-neutral)" }));

  return (
    <div>
      <PageHeader title="Financial Overview" description="Revenue, dues, and salary disbursement across Main Campus." />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Monthly Revenue" value={`PKR ${overview.fee.totalMonthlyRevenue.toLocaleString()}`} icon="wallet" iconTone="good" />
        <StatCard label="Pending Fees" value={`PKR ${overview.fee.pendingFees.toLocaleString()}`} icon="alert-triangle" iconTone="warning" />
        <StatCard label="Salary Expenses" value={`PKR ${salaryExpenses.toLocaleString()}`} icon="landmark" />
        <StatCard label="Today's Collection" value={`PKR ${overview.fee.todaysCollection.toLocaleString()}`} icon="trend-up" iconTone="good" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Revenue Trend</CardTitle>
          </CardHeader>
          <CardBody>
            <RevenueBarChart data={overview.revenueTrend} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Payment Status</CardTitle>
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
    </div>
  );
}
