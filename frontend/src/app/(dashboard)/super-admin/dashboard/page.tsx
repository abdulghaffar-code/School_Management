"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { ProgressBar, ProgressRing } from "@/components/ui/progress-ring";
import { Icon, type IconName } from "@/components/ui/icon";
import { RevenueBarChart } from "@/components/charts/fee-charts";
import { ExportReportModal } from "@/components/features/export-report-modal";
import { ActivityLogModal } from "@/components/features/activity-log-modal";
import { useDashboardOverview, useActivityFeed, useFeeStatusBreakdown } from "@/lib/api/dashboard";
import { useActiveCampusFilter } from "@/lib/session";
import { useMyCampus } from "@/lib/api/campuses";

export default function SuperAdminDashboardPage() {
  const router = useRouter();
  const [exportOpen, setExportOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const campusId = useActiveCampusFilter();
  const { data: activeCampus } = useMyCampus();
  const { data: overview, isLoading } = useDashboardOverview(campusId);
  const { data: activity = [] } = useActivityFeed(campusId);
  const { data: feeStatus = [] } = useFeeStatusBreakdown(campusId);
  const recentActivity = activity.slice(0, 4);

  const goToActivity = (entry: (typeof activity)[number]) => {
    if (!entry.href) return;
    router.push(entry.href);
  };

  if (isLoading || !overview) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading dashboard...</p>;
  }

  const paidPct = feeStatus.find((s) => s.label === "Paid")?.value ?? 0;
  const pendingPct = feeStatus.find((s) => s.label === "Pending")?.value ?? 0;
  const overduePct = feeStatus.find((s) => s.label === "Overdue")?.value ?? 0;

  return (
    <div>
      <PageHeader
        title="Overview"
        description={`Welcome back. Here is the current status of ${activeCampus ? activeCampus.name.split(",")[0] : "all campuses"}.`}
        actions={
          <Button onClick={() => setExportOpen(true)}>
            <Icon name="download" size={15} />
            Export Report
          </Button>
        }
      />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Students" value={String(overview.counts.students)} icon="users" trend="" trendTone="neutral" />
        <StatCard label="Total Teachers" value={String(overview.counts.teachers)} icon="user-check" trend="" trendTone="neutral" />
        <StatCard
          label="Fee Collection Rate"
          value={`${paidPct}%`}
          icon="wallet"
          trend=""
          trendTone="neutral"
          iconTone="good"
        />
        <StatCard
          label="Daily Attendance"
          value={overview.attendance.studentAttendanceRate !== null ? `${overview.attendance.studentAttendanceRate}%` : "Not marked yet"}
          icon="calendar-check"
          trend=""
          trendTone="neutral"
          iconTone="warning"
        />
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-info-bg text-info">
              <Icon name="landmark" size={20} />
            </span>
            <div>
              <p className="text-sm text-muted">Today&rsquo;s Income (Fees Collected)</p>
              <p className="text-2xl font-bold text-navy-900">PKR {overview.fee.todaysCollection.toLocaleString()}</p>
              <p className="mt-1 text-xs text-muted">{overview.fee.todaysTransactionCount} transactions today</p>
            </div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-critical-bg text-critical">
              <Icon name="wallet" size={20} />
            </span>
            <div>
              <p className="text-sm text-muted">This Month&rsquo;s Expenses</p>
              <p className="text-2xl font-bold text-navy-900">PKR {overview.expensesThisMonth.toLocaleString()}</p>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Today&rsquo;s Attendance</CardTitle>
          </CardHeader>
          <CardBody className="flex flex-col items-center gap-6 sm:flex-row sm:justify-around">
            <div className="flex flex-col items-center gap-3">
              <ProgressRing percent={overview.attendance.studentAttendanceRate ?? 0} size={128} />
              <div>
                <p className="text-center text-sm font-semibold text-navy-900">Student Attendance</p>
                <p className="mt-1 flex items-center justify-center gap-3 text-xs text-muted">
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-brand-500" /> Present</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-200" /> Absent</span>
                </p>
              </div>
            </div>
            <div className="flex flex-col items-center gap-3">
              <ProgressRing percent={overview.attendance.teacherAttendanceRate ?? 0} size={128} color="#0d1c3a" />
              <div>
                <p className="text-center text-sm font-semibold text-navy-900">Teacher Attendance</p>
                <p className="mt-1 flex items-center justify-center gap-3 text-xs text-muted">
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-navy-900" /> Present</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-200" /> Absent</span>
                </p>
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Monthly Fee Status</CardTitle>
          </CardHeader>
          <CardBody>
            <ProgressBar
              segments={[
                { value: paidPct, color: "var(--color-brand-500)" },
                { value: pendingPct + overduePct, color: "var(--color-critical)" },
              ]}
              height={12}
            />
            <div className="mt-4 flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-brand-500" />
                <span className="font-medium text-navy-900">Paid ({paidPct}%)</span>
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-critical" />
                <span className="font-medium text-navy-900">Pending + Overdue ({pendingPct + overduePct}%)</span>
              </span>
              <span className="font-bold text-navy-900">PKR {overview.fee.pendingFees.toLocaleString()} outstanding</span>
            </div>

            <div className="mt-6 border-t border-border pt-5">
              <p className="text-sm font-bold uppercase tracking-wide text-navy-900">Salary Disbursement</p>
              <div className="mt-4 grid grid-cols-2 divide-x divide-border text-center">
                <div className="px-4">
                  <Icon name="check-circle" size={20} className="mx-auto text-good" />
                  <p className="mt-2 text-2xl font-bold text-navy-900">{overview.salary.paidThisMonth}</p>
                  <p className="text-xs text-muted">Salaries Paid</p>
                </div>
                <div className="px-4">
                  <Icon name="clipboard" size={20} className="mx-auto text-critical" />
                  <p className="mt-2 text-2xl font-bold text-navy-900">{overview.salary.pendingThisMonth}</p>
                  <p className="text-xs text-muted">Salaries Pending</p>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader>
          <CardTitle>Fee Collection Summary</CardTitle>
        </CardHeader>
        <CardBody>
          <RevenueBarChart data={overview.revenueTrend} />
        </CardBody>
      </Card>

      <Card className="mt-5">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent Activity</CardTitle>
          <button type="button" onClick={() => setActivityOpen(true)} className="text-sm font-semibold text-brand-600 hover:text-brand-700">
            View All
          </button>
        </CardHeader>
        <CardBody className="space-y-1">
          {recentActivity.length === 0 && <p className="py-4 text-sm text-muted">No activity recorded yet.</p>}
          {recentActivity.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => goToActivity(item)}
              disabled={!item.href}
              className="flex w-full items-center justify-between gap-4 border-t border-border py-4 text-left first:border-0 first:pt-0 disabled:cursor-default enabled:hover:bg-slate-50 enabled:rounded-lg enabled:-mx-2 enabled:px-2"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                  <Icon name={item.icon as IconName} size={16} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-navy-900">{item.title}</p>
                  <p className="text-xs text-muted">{item.detail}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <span className="hidden text-xs text-muted sm:block">{item.time}</span>
                <Badge tone={feeStatusTone(item.status)}>{item.status}</Badge>
              </div>
            </button>
          ))}
        </CardBody>
      </Card>

      <ExportReportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <ActivityLogModal open={activityOpen} onClose={() => setActivityOpen(false)} entries={activity} />
    </div>
  );
}
