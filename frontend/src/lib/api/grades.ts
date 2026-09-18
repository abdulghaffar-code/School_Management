import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import type { GradeSubjectFeeConfig, FeeHead, TrashedGrade } from "../types";

interface ApiGrade {
  id: string;
  campusId: string;
  grade: string;
  shortCode: string;
  displayOrder: number;
  subjects: { id: string; name: string; icon: string }[];
  feeStructure: FeeHead[];
  /** Present only on the Trash listing (GET /grades/trash). */
  deletedAt?: string;
  activeSectionCount?: number;
}

function mapGrade(g: ApiGrade): GradeSubjectFeeConfig {
  return { id: g.id, campusId: g.campusId, grade: g.grade, shortCode: g.shortCode, displayOrder: g.displayOrder, subjects: g.subjects, feeStructure: g.feeStructure };
}

function mapTrashedGrade(g: ApiGrade): TrashedGrade {
  return { ...mapGrade(g), deletedAt: g.deletedAt ?? "", activeSectionCount: g.activeSectionCount ?? 0 };
}

/** Grades (class names, subjects, fee structures) are campus-scoped —
 * every campus configures its own from scratch. The optional campusId
 * narrows the fetch server-side; a campus-scoped account is always
 * narrowed to their own campus by the backend regardless. Cross-campus
 * admins should pass their active campus (useActiveCampusFilter) so a
 * picker never silently mixes two campuses' class lists. */
export function useGrades(campusId?: string) {
  return useQuery({
    queryKey: ["grades", campusId ?? "all"],
    queryFn: () => apiFetch<ApiGrade[]>("/grades", { query: { campusId } }).then((rows) => rows.map(mapGrade)),
  });
}

export interface GradeInput {
  /** Only sent by cross-campus callers creating under a picked campus; a
   * campus-scoped caller's campus comes from their session server-side. */
  campusId?: string;
  name: string;
  shortCode: string;
  displayOrder?: number;
  subjects?: { name: string; icon: string }[];
  feeHeads?: { label: string; amount: number }[];
}

export function useCreateGrade() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: GradeInput) => apiFetch<ApiGrade>("/grades", { method: "POST", body: input }).then(mapGrade),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["grades"] }),
  });
}

export function useUpdateGrade() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<GradeInput> }) =>
      apiFetch<ApiGrade>(`/grades/${id}`, { method: "PATCH", body: input }).then(mapGrade),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["grades"] }),
  });
}

/** Settings → Trash: every soft-deleted grade for the caller's campus
 * scope, oldest deletion first. */
export function useTrashedGrades(campusId?: string) {
  return useQuery({
    queryKey: ["grades", "trash", campusId ?? "all"],
    queryFn: () => apiFetch<ApiGrade[]>("/grades/trash", { query: { campusId } }).then((rows) => rows.map(mapTrashedGrade)),
  });
}

/** Reversible soft delete — the class vanishes from every picker/list
 * site-wide but stays restorable from the Trash. */
export function useTrashGrade() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/grades/${id}/trash`, { method: "PATCH" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["grades"] }),
  });
}

export function useRestoreGrade() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/grades/${id}/restore`, { method: "PATCH" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["grades"] }),
  });
}

/** Irreversible: the grade, its sections, and every student's records
 * under those sections are destroyed. Super-Admin-only server-side.
 * Invalidates everything — students and class lists are wiped with it. */
export function usePermanentlyDeleteGrade() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/grades/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
