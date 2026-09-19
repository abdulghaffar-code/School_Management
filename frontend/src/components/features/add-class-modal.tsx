"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useGrades } from "@/lib/api/grades";
import { useCampuses } from "@/lib/api/campuses";
import { useCreateClassSection } from "@/lib/api/classSections";
import { ApiError } from "@/lib/api-client";
import { useSession, useActiveCampusFilter } from "@/lib/session";
import type { ClassSection, GradeSubjectFeeConfig } from "@/lib/types";

const schema = z.object({
  gradeName: z.string().min(1, "Grade is required"),
  campusId: z.string().min(1, "Campus is required"),
  section: z.string().min(1, "Section is required").max(2, "Use a short section label, e.g. A"),
  room: z.string().optional(),
  // Kept as a string in the form so an empty input stays optional —
  // validated as a positive whole number only when provided.
  capacity: z
    .string()
    .optional()
    .refine((v) => !v || (/^\d+$/.test(v.trim()) && Number(v.trim()) > 0), "Capacity must be a positive whole number"),
});

type FormValues = z.infer<typeof schema>;

/** Derives a Grade.shortCode from a freely typed grade name — "Grade 9" →
 * "G9" (matches the seeded convention), anything else → its first letters
 * plus digits ("Class 1" → "C1"). Then appends -2, -3, … until it doesn't
 * collide with a shortCode this campus's grades already use ("Class 1"
 * typed into a campus that has "Grade 1" yields "C1", not the conflicting
 * "G1"; a second "Class 1" section reuses the existing grade instead of
 * ever reaching this point). Mirrors the backend's collision-safe
 * deriveGradeShortCode in bulkImport.service.js. */
function deriveGradeShortCode(name: string, existingCodes: Set<string>): string {
  const digits = name.match(/\d+/)?.[0];
  const letters = name.replace(/[^a-zA-Z]/g, "");
  const base = digits ? `${(letters[0] || "G").toUpperCase()}${digits}` : letters.slice(0, 3).toUpperCase() || "GRD";

  let candidate = base;
  let suffix = 2;
  while (existingCodes.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

/** New custom grades sort after every existing one by default (or by their
 * own number, if the name has one, e.g. "Grade 9" → 9) — keeps numbered
 * grades in order without guessing where a name like "Nursery" belongs;
 * reorder later from Settings if needed. */
function deriveGradeDisplayOrder(name: string, grades: GradeSubjectFeeConfig[]): number {
  const digits = name.match(/\d+/)?.[0];
  if (digits) return Number(digits);
  return grades.reduce((max, g) => Math.max(max, g.displayOrder), 0) + 1;
}

export function AddClassModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (section: ClassSection) => void;
}) {
  // Only the chosen campus's own grades are offered — grades are
  // campus-scoped, and the backend rejects a cross-campus grade/campus
  // pair. The campus is watched straight from the form (rather than
  // mirrored into extra state) so the grade list follows the picker live.
  const { user } = useSession();
  const activeCampusId = useActiveCampusFilter();
  const { data: campuses = [] } = useCampuses();
  const createClassSection = useCreateClassSection();
  const [submitError, setSubmitError] = useState("");
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });
  const watchedCampusId = useWatch({ control, name: "campusId" });
  const gradesCampusId = watchedCampusId || activeCampusId;
  const { data: grades = [] } = useGrades(gradesCampusId);

  // Pre-select the admin's currently active campus (see the Topbar campus
  // switcher) as a convenience default — still freely changeable.
  useEffect(() => {
    if (open && user?.campusId) setValue("campusId", user.campusId);
  }, [open, user, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError("");
    try {
      const typedName = values.gradeName.trim();
      const existingGrade = grades.find((g) => g.grade.trim().toLowerCase() === typedName.toLowerCase());
      // ONE request either way — an existing grade references it by id; a
      // brand-new name travels as newGrade and is created in the same
      // backend transaction as the section (the old flow awaited a
      // separate grade-create HTTP call first, which doubled the latency
      // and left the button half-disabled along the way).
      const section = await createClassSection.mutateAsync({
        ...(existingGrade ? { gradeId: existingGrade.id } : {}),
        ...(existingGrade
          ? {}
          : {
              newGrade: {
                name: typedName,
                shortCode: deriveGradeShortCode(typedName, new Set(grades.map((g) => g.shortCode))),
                displayOrder: deriveGradeDisplayOrder(typedName, grades),
              },
            }),
        campusId: values.campusId,
        section: values.section.trim().toUpperCase(),
        room: values.room || undefined,
        capacity: values.capacity ? Number(values.capacity.trim()) : undefined,
      });
      onCreated(section);
      reset();
      onClose();
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Unable to create the class. Please try again.");
    }
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add New Class"
      description="Create a new class section under an existing or brand new grade. Subjects, periods, and this class's homeroom teacher — automatically whoever teaches its first period — are set from Settings, Academic Schedules."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={createClassSection.isPending}>
            <Icon name={createClassSection.isPending ? "loader" : "plus"} size={15} className={createClassSection.isPending ? "animate-spin" : ""} />
            {createClassSection.isPending ? "Creating..." : "Create Class"}
          </Button>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Grade"
          required
          hint={
            gradesCampusId
              ? "Type an existing class of this campus or a brand new one — new classes are created automatically under this campus."
              : "Select a campus first to see its existing classes."
          }
        >
          <Input placeholder="e.g., Grade 9 or Nursery" list="grade-suggestions" autoComplete="off" {...register("gradeName")} />
          <datalist id="grade-suggestions">
            {grades.map((g) => (
              <option key={g.id} value={g.grade} />
            ))}
          </datalist>
          {errors.gradeName && <p className="mt-1.5 text-sm text-critical">{errors.gradeName.message}</p>}
        </Field>
        <Field label="Section" required>
          <Input placeholder="e.g., A" {...register("section")} />
          {errors.section && <p className="mt-1.5 text-sm text-critical">{errors.section.message}</p>}
        </Field>
        <Field label="Campus" required>
          <Select defaultValue="" {...register("campusId")}>
            <option value="" disabled>
              Select campus...
            </option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          {errors.campusId && <p className="mt-1.5 text-sm text-critical">{errors.campusId.message}</p>}
        </Field>
        <Field label="Room" hint="Optional, can be assigned later.">
          <Input placeholder="e.g., 101" {...register("room")} />
        </Field>
        <Field label="Capacity" hint="Optional — maximum students this class can hold.">
          <Input type="number" min={1} placeholder="e.g., 40" {...register("capacity")} />
          {errors.capacity && <p className="mt-1.5 text-sm text-critical">{errors.capacity.message}</p>}
        </Field>

        {submitError && (
          <p className="sm:col-span-2 rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{submitError}</p>
        )}
      </form>
    </Modal>
  );
}
