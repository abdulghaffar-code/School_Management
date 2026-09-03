"use client";

import { useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { Avatar } from "@/components/ui/avatar";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { useMyTeacherRecord } from "@/lib/api/teachers";
import { useClassSections } from "@/lib/api/classSections";
import { useStudentsForClassSections } from "@/lib/api/students";
import { useTeacherTimetable } from "@/lib/api/timetable";
import { apiFetch } from "@/lib/api-client";

export default function TeacherStudentsPage() {
  const { data: profile } = useMyTeacherRecord();
  const { data: allSections = [] } = useClassSections();
  // Every class this teacher takes ANY period in, per the real weekly
  // timetable — not just their homeroom class. Matches teacher/classes/page.tsx.
  const { data: taughtSlots = [] } = useTeacherTimetable(profile?.id ?? "");
  const myClasses = useMemo(() => {
    const taughtClassIds = new Set(taughtSlots.map((slot) => slot.classId));
    return allSections.filter((s) => taughtClassIds.has(s.id));
  }, [allSections, taughtSlots]);

  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");

  const rosterQueries = useStudentsForClassSections(myClasses.map((s) => s.id));
  const roster = rosterQueries.flatMap((q) => q.data ?? []);
  const loading = rosterQueries.some((q) => q.isLoading);

  const attendanceQueries = useQueries({
    queries: roster.map((student) => ({
      queryKey: ["students", student.id, "attendance-summary"],
      queryFn: () => apiFetch<{ monthlySummary: { percent: number | null }[] }>(`/students/${student.id}/attendance/summary`),
    })),
  });

  const filtered = useMemo(() => {
    return roster.filter((s) => {
      if (classFilter !== "all" && s.classId !== classFilter) return false;
      if (search && !s.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [roster, search, classFilter]);

  return (
    <div>
      <PageHeader title="My Students" description="Students enrolled across every class you teach a period in." />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row">
          <Input icon="search" placeholder="Search students..." value={search} onChange={(e) => setSearch(e.target.value)} className="sm:max-w-xs" />
          <Select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="sm:max-w-[200px]">
            <option value="all">All My Classes</option>
            {myClasses.map((section) => (
              <option key={section.id} value={section.id}>
                {section.grade}, Section {section.section}
              </option>
            ))}
          </Select>
        </div>

        {loading ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading students...</p>
        ) : filtered.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">No students match the current filters.</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Roll No</Th>
                <Th>Student Name</Th>
                <Th>Class</Th>
                <Th>Attendance</Th>
                <Th>Fee Status</Th>
              </tr>
            </THead>
            <tbody>
              {filtered.map((student) => {
                const index = roster.indexOf(student);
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
                    <Td className="text-muted">{student.className}</Td>
                    <Td className="font-semibold">{rate}%</Td>
                    <Td>
                      <Badge tone={feeStatusTone(student.feeStatus)}>{student.feeStatus}</Badge>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
