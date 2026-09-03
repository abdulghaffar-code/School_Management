"use client";

import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { useMyTeacherRecord } from "@/lib/api/teachers";
import { useClassSections } from "@/lib/api/classSections";
import { useStudents } from "@/lib/api/students";
import { useTeacherTimetable } from "@/lib/api/timetable";
import { apiFetch } from "@/lib/api-client";
import type { ClassSection } from "@/lib/types";

function ActiveClassRoster({ section }: { section: ClassSection }) {
  const { data: roster = [] } = useStudents({ classSectionId: section.id });

  const attendanceQueries = useQueries({
    queries: roster.map((student) => ({
      queryKey: ["students", student.id, "attendance-summary"],
      queryFn: () => apiFetch<{ monthlySummary: { percent: number | null }[] }>(`/students/${student.id}/attendance/summary`),
    })),
  });

  return (
    <Table>
      <THead>
        <tr>
          <Th>Roll No</Th>
          <Th>Student Name</Th>
          <Th>Guardian Contact</Th>
          <Th>Attendance Rate</Th>
        </tr>
      </THead>
      <tbody>
        {roster.map((student, index) => {
          const monthly = attendanceQueries[index]?.data?.monthlySummary ?? [];
          const rate = monthly.at(-1)?.percent ?? 0;
          return (
            <Tr key={student.id}>
              <Td className="font-medium">{student.rollNo}</Td>
              <Td>
                <span className="flex items-center gap-3">
                  <Avatar seed={student.photoSeed} size={30} />
                  <span className="font-semibold">{student.name}</span>
                </span>
              </Td>
              <Td className="text-muted">{student.contact}</Td>
              <Td className="font-semibold">{rate}%</Td>
            </Tr>
          );
        })}
      </tbody>
    </Table>
  );
}

export default function TeacherClassesPage() {
  const [active, setActive] = useState<ClassSection | null>(null);
  const { data: profile } = useMyTeacherRecord();
  const { data: allSections = [] } = useClassSections();
  // Every class this teacher takes ANY period in, per the real weekly
  // timetable — not just the one class they happen to be homeroom teacher
  // of (ClassSection.teacherId). Homeroom is a separate, narrower concept:
  // it's still called out below with a badge, and it's the only thing that
  // gates attendance-marking (see teacher/attendance/page.tsx).
  const { data: taughtSlots = [] } = useTeacherTimetable(profile?.id ?? "");
  const taughtClassIds = new Set(taughtSlots.map((slot) => slot.classId));
  const myClasses = allSections.filter((s) => taughtClassIds.has(s.id));

  return (
    <div>
      <PageHeader title="My Classes" description="Every class you teach a period in this term." />

      {myClasses.length === 0 && <p className="px-6 py-14 text-center text-sm text-muted">No classes assigned to you yet.</p>}

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {myClasses.map((section) => (
          <Card key={section.id} className="p-6">
            <div className="flex items-start justify-between">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-navy-900">
                <Icon name="layers" size={20} />
              </span>
              <div className="flex gap-1.5">
                {section.teacherId === profile?.id && <Badge tone="good">Homeroom</Badge>}
                <Badge tone="info">{section.code}</Badge>
              </div>
            </div>
            <p className="mt-4 text-lg font-bold text-navy-900">
              {section.grade}, Section {section.section}
            </p>
            {section.subjectFocus && <p className="text-sm text-muted">{section.subjectFocus}</p>}
            <p className="mt-3 flex items-center gap-2 text-sm text-navy-900">
              <Icon name="users" size={14} className="text-slate-400" />
              {section.studentsEnrolled} Students Enrolled
            </p>
            <Button className="mt-5 w-full" variant="dark" onClick={() => setActive(section)}>
              View Roster
              <Icon name="arrow-right" size={15} />
            </Button>
          </Card>
        ))}
      </div>

      {active && (
        <Card className="mt-6">
          <div className="flex items-center justify-between border-b border-border px-6 py-5">
            <p className="text-lg font-bold text-navy-900">
              {active.grade}, Section {active.section} Roster
            </p>
            <button onClick={() => setActive(null)} className="text-sm font-semibold text-brand-600">
              Close
            </button>
          </div>
          <ActiveClassRoster section={active} />
        </Card>
      )}
    </div>
  );
}
