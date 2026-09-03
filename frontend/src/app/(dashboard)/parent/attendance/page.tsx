"use client";

import { PageHeader } from "@/components/layout/app-shell";
import { ProfileAttendancePanel } from "@/components/features/profile-attendance-panel";
import { useMyChildren } from "@/lib/api/students";

export default function ParentAttendancePage() {
  const { data: children = [], isLoading } = useMyChildren();
  const child = children[0];

  return (
    <div>
      <PageHeader title="Child Attendance" description="Monthly attendance record for your child." />
      {isLoading && <p className="text-sm text-muted">Loading...</p>}
      {!isLoading && !child && <p className="text-sm text-muted">No student record is linked to your account yet.</p>}
      {child && <ProfileAttendancePanel entityId={child.id} entityType="student" showActivityLog />}
    </div>
  );
}
