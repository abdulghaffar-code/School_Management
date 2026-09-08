"use client";

import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ProgressBar } from "@/components/ui/progress-ring";
import { useClassSections } from "@/lib/api/classSections";
import { useDashboardOverview } from "@/lib/api/dashboard";
import { apiFetch } from "@/lib/api-client";
import type { ApiStudentAttendanceRow } from "@/lib/api/attendance";
import { useActiveCampusFilter } from "@/lib/session";

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function AccountantAttendancePage() {
  const date = todayIso();
  const campusId = useActiveCampusFilter();

  const { data: classSections = [] } = useClassSections({ campusId });
  const { data: overview } = useDashboardOverview(campusId);

  const classAttendanceQueries = useQueries({
    queries: classSections.map((section) => ({
      queryKey: ["attendance", "class", section.id, date],
      queryFn: () => apiFetch<ApiStudentAttendanceRow[]>("/attendance/students", { query: { classSectionId: section.id, date, pageSize: 100 } }),
    })),
  });

  const totalEnrolled = classSections.reduce((sum, s) => sum + s.studentsEnrolled, 0);
  const studentAttendanceRate = overview?.attendance.studentAttendanceRate ?? 0;
  const presentToday = classAttendanceQueries.reduce((sum, q) => sum + (q.data?.filter((r) => r.status === "PRESENT").length ?? 0), 0);
  const markedToday = classAttendanceQueries.reduce((sum, q) => sum + (q.data?.length ?? 0), 0);

  return (
    <div>
      <PageHeader
        title="Mark Attendance"
        description="Select a class to record or review today's student attendance."
      />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Enrolled" value={totalEnrolled.toLocaleString()} icon="users" />
        <StatCard label="Present Today" value={presentToday.toLocaleString()} icon="check-circle" iconTone="good" />
        <StatCard label="Marked Today" value={`${markedToday} / ${totalEnrolled}`} icon="list-checks" />
        <StatCard label="Attendance Rate" value={`${studentAttendanceRate}%`} icon="trend-up" iconTone="good" />
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {classSections.map((section, index) => {
          const rows = classAttendanceQueries[index]?.data ?? [];
          const present = rows.filter((r) => r.status === "PRESENT").length;
          const rate = rows.length > 0 ? Math.round((present / rows.length) * 100) : null;
          const critical = rate !== null && rate < 85;
          return (
            <Card key={section.id} className={critical ? "border-critical/50 p-5" : "p-5"}>
              <div className="flex items-center justify-between">
                <p className="text-lg font-bold text-navy-900">{section.grade}</p>
                <Badge tone="neutral">Room {section.room ?? "N/A"}</Badge>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                <Icon name="user-check" size={14} />
                {section.teacherName}
              </p>
              <div className="mt-4 flex items-end justify-between">
                <div>
                  <p className="text-xs text-muted">Today&rsquo;s Rate</p>
                  <p className={`text-2xl font-bold ${critical ? "text-critical" : "text-brand-600"}`}>{rate === null ? "Not marked" : `${rate}%`}</p>
                </div>
                <p className="text-sm text-muted">
                  Students <span className="font-semibold text-navy-900">{present} / {section.studentsEnrolled}</span>
                </p>
              </div>
              <div className="mt-3">
                <ProgressBar segments={[{ value: rate ?? 0, color: critical ? "var(--color-critical)" : "var(--color-brand-500)" }, { value: 100 - (rate ?? 0), color: "#e3e7f0" }]} />
              </div>
              <Link href={`/accountant/attendance/${section.id}`} className="mt-5 block">
                <Button className="w-full" variant="dark">
                  <Icon name="list-checks" size={15} />
                  Manage Attendance
                </Button>
              </Link>
            </Card>
          );
        })}
      </div>
    </div>
  );
}