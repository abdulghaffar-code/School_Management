"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SlideOver } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useTeachers } from "@/lib/api/teachers";
import { useAssignSlot, useDeleteSlot } from "@/lib/api/timetable";
import { useClassSections } from "@/lib/api/classSections";
import { useGrades } from "@/lib/api/grades";
import { ApiError } from "@/lib/api-client";
import type { TimetableEntry } from "@/lib/types";

export function AssignSlotPanel({
  open,
  onClose,
  entry,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  entry: TimetableEntry | null;
  onSaved: (action: "assigned" | "unassigned") => void;
}) {
  const { data: classSections = [] } = useClassSections();
  // Teachers are scoped to the TARGET class's own campus (not merely the
  // admin's active-campus filter) — a cross-campus teacher can never be
  // assigned here, and the backend enforces the same rule. The query is
  // disabled (not just filtered) until the class's campus is known, so the
  // panel never even downloads another campus's staff list.
  const classCampusId = entry ? classSections.find((s) => s.id === entry.classSectionId)?.campusId : undefined;
  // Subjects live on the class's grade, and grades are campus-scoped —
  // fetch only the target class's campus's grade configurations.
  const { data: grades = [] } = useGrades(classCampusId);
  const { data: teachers = [] } = useTeachers(classCampusId ? { campusId: classCampusId } : {}, { enabled: !!classCampusId });
  const assignSlot = useAssignSlot();
  const deleteSlot = useDeleteSlot();
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [error, setError] = useState("");
  const activeTeachers = teachers.filter((t) => t.status === "Active");

  // Subjects offered here are scoped to this class's own grade (configured
  // under Settings, Subjects and Fee) — not every subject in the system.
  const gradeId = entry ? classSections.find((s) => s.id === entry.classSectionId)?.gradeId : undefined;
  const grade = gradeId ? grades.find((g) => g.id === gradeId) : undefined;
  const subjects = grade?.subjects ?? [];

  useEffect(() => {
    if (open && entry) {
      setSubjectId(entry.subjectId ?? "");
      setTeacherId(entry.teacherId ?? "");
      setError("");
    }
  }, [open, entry]);

  if (!entry) return null;

  const handleAssign = async () => {
    if (!subjectId || !teacherId) {
      setError("Select both a subject and a teacher.");
      return;
    }
    setError("");
    try {
      await assignSlot.mutateAsync({
        versionId: entry.versionId,
        periodSlotDefId: entry.periodSlotDefId,
        dayOfWeek: entry.dayOfWeek,
        classSectionId: entry.classSectionId,
        subjectId,
        teacherId,
      });
      onSaved("assigned");
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to assign this slot. Please try again.");
    }
  };

  const handleUnassign = async () => {
    if (!entry.slotId) return;
    setError("");
    try {
      await deleteSlot.mutateAsync(entry.slotId);
      onSaved("unassigned");
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to remove this assignment. Please try again.");
    }
  };

  const busy = assignSlot.isPending || deleteSlot.isPending;

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title="Assign Subject and Teacher"
      eyebrow={
        <>
          <p className="flex items-center gap-2">
            <Icon name="users" size={14} />
            Target: {entry.classLabel}
          </p>
          <p className="flex items-center gap-2">
            <Icon name="clock" size={14} />
            Slot: Period {entry.periodIndex + 1}
          </p>
        </>
      }
      footer={
        <>
          {entry.slotId && (
            <Button variant="danger" className="mr-auto" onClick={handleUnassign} disabled={busy}>
              <Icon name="trash" size={15} />
              Unassign
            </Button>
          )}
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={handleAssign} disabled={busy}>
            <Icon name="save" size={15} />
            {busy ? "Saving..." : "Confirm and Assign Slot"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {entry.periodIndex === 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-info bg-info-bg px-3 py-2.5 text-sm text-info">
            <Icon name="info" size={15} className="mt-0.5 shrink-0" />
            <p>This is Period 1 — the teacher assigned here also becomes {entry.classLabel}&apos;s homeroom teacher.</p>
          </div>
        )}
        <Field label="Class or Section">
          <Select disabled defaultValue={entry.classLabel}>
            <option>{entry.classLabel}</option>
          </Select>
        </Field>
        <Field label="Select Subject" required>
          {subjects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted">
              {grade?.grade ?? "This grade"} has no subjects configured yet.{" "}
              <Link href="/super-admin/settings/subjects-fee" className="font-semibold text-brand-600 hover:text-brand-700">
                Add subjects first
              </Link>
              .
            </div>
          ) : (
            <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="" disabled>
                Choose a subject...
              </option>
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Assign Teacher" required>
          <Select value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
            <option value="" disabled>
              Choose a teacher...
            </option>
            {activeTeachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.name}
              </option>
            ))}
          </Select>
        </Field>

        {error && (
          <div className="rounded-lg border border-critical/30 bg-critical-bg p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-critical">
              <Icon name="alert-triangle" size={15} />
              {error}
            </p>
          </div>
        )}
      </div>
    </SlideOver>
  );
}
