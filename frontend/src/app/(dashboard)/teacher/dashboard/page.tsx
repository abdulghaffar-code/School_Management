"use client";

import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { useEffectiveUser } from "@/lib/session";
import { useMyTeacherRecord } from "@/lib/api/teachers";
import { useClassSections } from "@/lib/api/classSections";
import { useTeacherTimetable } from "@/lib/api/timetable";
import { useTeacherAttendanceSummary } from "@/lib/api/attendance";
import { classLabel } from "@/lib/class-label";

const TODAY_NAME = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"][new Date().getDay()];

export default function TeacherDashboardPage() {
  const user = useEffectiveUser();
  const { data: profile, isLoading } = useMyTeacherRecord();
  const { data: allSections = [] } = useClassSections();
  const { data: timetable = [] } = useTeacherTimetable(profile?.id ?? "");
  const { data: attendanceSummary } = useTeacherAttendanceSummary(profile?.id ?? "");

  if (isLoading) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading your dashboard...</p>;
  }

  // Every class this teacher takes ANY period in, per the real weekly
  // timetable — not just their homeroom class (ClassSection.teacherId).
  // Matches the same fix already applied to teacher/classes/page.tsx and
  // teacher/students/page.tsx; this dashboard card had been missed.
  const taughtClassIds = new Set(timetable.map((slot) => slot.classId));
  const myClasses = allSections.filter((s) => taughtClassIds.has(s.id));
  const todaysPeriods = timetable.filter((slot) => slot.day === TODAY_NAME).sort((a, b) => a.start.localeCompare(b.start));
  const totalStudents = myClasses.reduce((sum, s) => sum + s.studentsEnrolled, 0);
  const attendanceRate = attendanceSummary?.monthlySummary.at(-1)?.percent ?? 0;

  return (
    <div>
      <PageHeader title={`Welcome, ${user.name}`} description="Here is your teaching schedule and class overview for today." />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My Classes" value={String(myClasses.length)} icon="layers" />
        <StatCard label="Total Students" value={String(totalStudents)} icon="users" />
        <StatCard label="Today's Periods" value={String(todaysPeriods.length)} icon="clock" />
        <StatCard label="My Attendance" value={`${attendanceRate}%`} icon="calendar-check" iconTone="good" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Today&rsquo;s Schedule</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            {todaysPeriods.length === 0 && <p className="text-sm text-muted">No periods scheduled for today.</p>}
            {todaysPeriods.map((period) => {
              const section = allSections.find((s) => s.id === period.classId);
              return (
                <div key={`${period.day}-${period.start}-${period.classId}`} className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-sm font-bold text-brand-600">
                      {period.periodLabel}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-navy-900">
                        {section ? classLabel(section.grade, section.section) : period.subject}
                      </p>
                      <p className="text-xs text-muted">
                        {period.start} to {period.end}
                      </p>
                    </div>
                  </div>
                  {section?.room && <Badge tone="neutral">Room {section.room}</Badge>}
                </div>
              );
            })}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>My Classes</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            {myClasses.length === 0 && <p className="text-sm text-muted">No classes assigned yet.</p>}
            {myClasses.map((section) => (
              <Link
                key={section.id}
                href="/teacher/classes"
                className="flex items-center justify-between rounded-lg border border-border px-4 py-3 hover:border-brand-300"
              >
                <div>
                  <p className="text-sm font-semibold text-navy-900">
                    {section.grade}, Section {section.section}
                  </p>
                  <p className="text-xs text-muted">{section.studentsEnrolled} students</p>
                </div>
                <Icon name="arrow-right" size={15} className="text-slate-400" />
              </Link>
            ))}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
