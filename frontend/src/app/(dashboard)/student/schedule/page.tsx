"use client";

import { PageHeader } from "@/components/layout/app-shell";
import { TimetablePanel } from "@/components/features/timetable-panel";
import { useMyStudentRecord } from "@/lib/api/students";
import { useClassTimetable } from "@/lib/api/timetable";

export default function StudentSchedulePage() {
  const { data: student, isLoading } = useMyStudentRecord();
  const { data: slots = [] } = useClassTimetable(student?.classId ?? "");

  return (
    <div>
      <PageHeader title="My Weekly Schedule" description="Your class timetable for the current week." />
      {isLoading ? (
        <p className="px-6 py-14 text-center text-sm text-muted">Loading schedule...</p>
      ) : (
        <TimetablePanel slots={slots} showTeacher emptyMessage="No timetable has been set up for your class yet." />
      )}
    </div>
  );
}
