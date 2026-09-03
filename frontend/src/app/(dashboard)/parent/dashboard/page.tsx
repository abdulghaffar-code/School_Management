"use client";

import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { useMyChildren } from "@/lib/api/students";
import { apiFetch } from "@/lib/api-client";

export default function ParentDashboardPage() {
  const { data: children = [], isLoading } = useMyChildren();

  // One attendance-summary fetch per child, run in parallel — useQueries
  // (not a loop of useStudentAttendanceSummary calls) because the number
  // of children isn't known until the query above resolves.
  const attendanceQueries = useQueries({
    queries: children.map((child) => ({
      queryKey: ["students", child.id, "attendance-summary"],
      queryFn: () => apiFetch<{ monthlySummary: { percent: number | null }[] }>(`/students/${child.id}/attendance/summary`),
      enabled: !!child.id,
    })),
  });

  if (isLoading) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading...</p>;
  }

  if (children.length === 0) {
    return (
      <div>
        <PageHeader title="Welcome" description="Overview of your children's academic and fee records." />
        <p className="px-6 py-14 text-center text-sm text-muted">No student records are linked to your account yet.</p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Welcome" description="Overview of your children's academic and fee records." />

      <div className="grid gap-5 sm:grid-cols-2">
        {children.map((child, index) => {
          const monthly = attendanceQueries[index]?.data?.monthlySummary ?? [];
          const attendanceRate = monthly.at(-1)?.percent ?? 0;
          return (
            <Card key={child.id} className="p-6">
              <div className="flex items-center gap-4">
                <Avatar seed={child.photoSeed} size={56} />
                <div>
                  <p className="text-lg font-bold text-navy-900">{child.name}</p>
                  <p className="text-sm text-muted">{child.className}</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-4">
                <div className="rounded-lg border border-border p-3 text-center">
                  <p className="text-xl font-bold text-navy-900">{attendanceRate}%</p>
                  <p className="text-xs text-muted">Attendance</p>
                </div>
                <div className="rounded-lg border border-border p-3 text-center">
                  <Badge tone={feeStatusTone(child.feeStatus)}>{child.feeStatus}</Badge>
                  <p className="mt-1 text-xs text-muted">Fee Status</p>
                </div>
              </div>
              <div className="mt-5 flex gap-3">
                <Link href="/parent/attendance" className="flex-1 rounded-lg border border-border py-2 text-center text-sm font-semibold text-navy-900 hover:bg-slate-50">
                  View Attendance
                </Link>
                <Link href="/parent/fees" className="flex-1 rounded-lg bg-brand-500 py-2 text-center text-sm font-semibold text-white hover:bg-brand-600">
                  View Fees
                </Link>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="mt-5 flex items-start gap-3 p-5">
        <Icon name="info" size={18} className="mt-0.5 shrink-0 text-brand-600" />
        <p className="text-sm text-muted">
          You are viewing records for the guardian account linked to the students above. Contact the school office
          for changes to guardian access.
        </p>
      </Card>
    </div>
  );
}
