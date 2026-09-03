"use client";

import { PageHeader } from "@/components/layout/app-shell";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { useMyStudentRecord } from "@/lib/api/students";
import { useClassTimetable } from "@/lib/api/timetable";
import { useStudentAttendanceSummary } from "@/lib/api/attendance";

const TODAY_NAME = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"][new Date().getDay()];

export default function StudentDashboardPage() {
  const { data: profile, isLoading } = useMyStudentRecord();
  const { data: timetable = [] } = useClassTimetable(profile?.classId ?? "");
  const { data: attendanceSummary } = useStudentAttendanceSummary(profile?.id ?? "");

  if (isLoading) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading your dashboard...</p>;
  }

  if (!profile) {
    return <p className="px-6 py-14 text-center text-sm text-muted">No student profile is linked to your account yet.</p>;
  }

  const todaysPeriods = timetable.filter((slot) => slot.day === TODAY_NAME).sort((a, b) => a.start.localeCompare(b.start));
  const attendanceRate = attendanceSummary?.monthlySummary.at(-1)?.percent ?? 0;

  return (
    <div>
      <PageHeader title={`Welcome, ${profile.name}`} description={`${profile.className}. Here is your academic snapshot.`} />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Attendance Rate" value={`${attendanceRate}%`} icon="calendar-check" iconTone="good" />
        <StatCard label="Fee Status" value={profile.feeStatus} icon="wallet" iconTone={profile.feeStatus === "Paid" ? "good" : "warning"} />
        <StatCard label="Roll Number" value={profile.rollNo} icon="id-card" />
        <StatCard label="Class" value={profile.className} icon="layers" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Today&rsquo;s Schedule</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            {todaysPeriods.length === 0 && <p className="text-sm text-muted">No periods scheduled for today.</p>}
            {todaysPeriods.map((period) => (
              <div key={`${period.start}-${period.subject}`} className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
                <span className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-sm font-bold text-brand-600">
                    {period.periodLabel}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-navy-900">{period.subject}</span>
                    <span className="block text-xs text-muted">{period.start} to {period.end}</span>
                  </span>
                </span>
                <Icon name="book" size={16} className="text-slate-400" />
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Fee Status</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="flex items-start gap-3">
              <span className={`mt-1.5 h-2 w-2 rounded-full ${profile.feeStatus === "Paid" ? "bg-good" : "bg-warning"}`} />
              <div>
                <p className="text-sm font-semibold text-navy-900">
                  {profile.feeStatus === "Paid" ? "Fees up to date" : `Fee status: ${profile.feeStatus}`}
                </p>
                <p className="text-xs text-muted">See the Fees page for your full monthly ledger.</p>
              </div>
            </div>
            <Badge tone={feeStatusTone(profile.feeStatus)} className="mt-2">
              {profile.feeStatus}
            </Badge>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
