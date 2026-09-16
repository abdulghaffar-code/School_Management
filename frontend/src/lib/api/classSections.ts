import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import type { ClassSection } from "../types";

interface ApiClassSection {
  id: string;
  grade: string;
  gradeId: string;
  section: string;
  subjectFocus: string | null;
  campusId: string;
  teacherId: string | null;
  teacherName: string;
  room: string | null;
  capacity: number | null;
  code: string;
  status: "ACTIVE" | "ARCHIVED";
  displayOrder: number;
  studentsEnrolled: number;
}

function mapSection(s: ApiClassSection): ClassSection {
  return {
    id: s.id,
    grade: s.grade,
    gradeId: s.gradeId,
    section: s.section,
    subjectFocus: s.subjectFocus ?? undefined,
    teacherName: s.teacherName,
    teacherId: s.teacherId ?? "",
    room: s.room ?? undefined,
    capacity: s.capacity ?? undefined,
    studentsEnrolled: s.studentsEnrolled,
    code: s.code,
    campusId: s.campusId,
    status: s.status === "ARCHIVED" ? "Archived" : "Active",
    displayOrder: s.displayOrder,
  };
}

export function useClassSections(query: { campusId?: string; gradeId?: string; status?: "ACTIVE" | "ARCHIVED" } = {}) {
  return useQuery({
    queryKey: ["class-sections", query],
    queryFn: () => apiFetch<ApiClassSection[]>("/class-sections", { query: { pageSize: 100, ...query } }).then((rows) => rows.map(mapSection)),
  });
}

export function useClassSection(id: string | null) {
  return useQuery({
    queryKey: ["class-sections", id],
    queryFn: () => apiFetch<ApiClassSection>(`/class-sections/${id}`).then(mapSection),
    enabled: !!id,
  });
}

export interface ClassSectionInput {
  /** Either an existing gradeId, or newGrade to create the grade in the
   * same request/transaction — the two-request dance (create grade, then
   * create section) is what made adding a class feel so slow. */
  gradeId?: string;
  campusId: string;
  section: string;
  subjectFocus?: string;
  // No teacherId — the homeroom teacher is derived from whoever teaches
  // period 1 (see backend/src/services/timetable.service.js), never set
  // directly through this endpoint.
  room?: string;
  capacity?: number;
  newGrade?: { name: string; shortCode: string; displayOrder?: number };
}

export function useCreateClassSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ClassSectionInput) => apiFetch<ApiClassSection>("/class-sections", { method: "POST", body: input }).then(mapSection),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["class-sections"] }),
  });
}

/** Persists the Classes page's drag-and-drop order — campus-wide data, so
 * every user (and every class picker site-wide) sees the same sequence. */
export function useReorderClassSections() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderedIds: string[]) => apiFetch("/class-sections/reorder", { method: "POST", body: { orderedIds } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["class-sections"] }),
  });
}

export function useUpdateClassSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<ClassSectionInput> }) =>
      apiFetch<ApiClassSection>(`/class-sections/${id}`, { method: "PATCH", body: input }).then(mapSection),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["class-sections"] }),
  });
}

/** Genuinely, irreversibly deletes a class section — Super-Admin-only, and
 * only when completely empty (no students of any status, no timetable
 * slots, no attendance history). Archive (below) is the everyday,
 * reversible action. */
export function useDeleteClassSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/class-sections/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["class-sections"] }),
  });
}

export function useArchiveClassSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<ApiClassSection>(`/class-sections/${id}/archive`, { method: "PATCH" }).then(mapSection),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["class-sections"] }),
  });
}
