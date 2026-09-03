"use client";

import { PageHeader } from "@/components/layout/app-shell";
import { TimetablePanel } from "@/components/features/timetable-panel";
import { useMyTeacherRecord } from "@/lib/api/teachers";
import { useTeacherTimetable } from "@/lib/api/timetable";

export default function TeacherSchedulePage() {
  const { data: teacher, isLoading } = useMyTeacherRecord();
  const { data: slots = [] } = useTeacherTimetable(teacher?.id ?? "");

  return (
    <div>
      <PageHeader title="My Weekly Schedule" description="Your teaching periods across the current week." />
      {isLoading ? (
        <p className="px-6 py-14 text-center text-sm text-muted">Loading schedule...</p>
      ) : (
        <TimetablePanel slots={slots} showClass emptyMessage="No periods have been assigned to you yet." />
      )}
    </div>
  );
}
