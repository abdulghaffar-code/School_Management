"use client";

import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ProgressBar } from "@/components/ui/progress-ring";
import { useMyTeacherRecord } from "@/lib/api/teachers";
import { useClassSections } from "@/lib/api/classSections";
import { apiFetch } from "@/lib/api-client";
import type { ApiStudentAttendanceRow } from "@/lib/api/attendance";

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function TeacherAttendancePage() {
  const date = todayIso();

  const { data: profile } = useMyTeacherRecord();
  const { data: allSections = [] } = useClassSections();
  const myClasses = allSections.filter((s) => s.teacherId === profile?.id);

  const attendanceQueries = useQueries({
    queries: myClasses.map((section) => ({
      queryKey: ["attendance", "class", section.id, date],
      queryFn: () => apiFetch<ApiStudentAttendanceRow[]>("/attendance/students", { query: { classSectionId: section.id, date, pageSize: 100 } }),
    })),
  });

  return (
    <div>
      <PageHeader title="Mark Attendance" description="Select a class you teach to record or review student attendance." />

      {myClasses.length === 0 && <p className="px-6 py-14 text-center text-sm text-muted">No classes assigned to you yet.</p>}

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {myClasses.map((section, index) => {
          const rows = attendanceQueries[index]?.data ?? [];
          const present = rows.filter((r) => r.status === "PRESENT").length;
          const rate = rows.length > 0 ? Math.round((present / rows.length) * 100) : null;
          const enrolled = section.studentsEnrolled;
          return (
            <Card key={section.id} className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-lg font-bold text-navy-900">
                  {section.grade}, {section.section}
                </p>
                <Badge tone="neutral">Room {section.room ?? "N/A"}</Badge>
              </div>
              <div className="mt-4 flex items-end justify-between">
                <div>
                  <p className="text-xs text-muted">Today&rsquo;s Rate</p>
                  <p className="text-2xl font-bold text-brand-600">{rate === null ? "Not marked" : `${rate}%`}</p>
                </div>
                <p className="text-sm text-muted">
                  <span className="font-semibold text-navy-900">{present} / {enrolled}</span> present
                </p>
              </div>
              <div className="mt-3">
                <ProgressBar segments={[{ value: rate ?? 0, color: "var(--color-brand-500)" }, { value: 100 - (rate ?? 0), color: "#e3e7f0" }]} />
              </div>
              <Link href={`/teacher/attendance/${section.id}`}>
                <Button className="mt-5 w-full">
                  <Icon name="list-checks" size={15} />
                  Mark Attendance
                </Button>
              </Link>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
