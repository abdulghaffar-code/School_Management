"use client";

import { PageHeader } from "@/components/layout/app-shell";
import { ProfileAttendancePanel } from "@/components/features/profile-attendance-panel";
import { useMyStudentRecord } from "@/lib/api/students";

export default function StudentAttendancePage() {
  const { data: me, isLoading } = useMyStudentRecord();

  return (
    <div>
      <PageHeader title="My Attendance" description="Your monthly attendance record and recent activity log." />
      {isLoading && <p className="text-sm text-muted">Loading...</p>}
      {me && <ProfileAttendancePanel entityId={me.id} entityType="student" showActivityLog />}
    </div>
  );
}
