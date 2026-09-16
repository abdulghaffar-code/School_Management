import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import type { GradeSubjectFeeConfig, FeeHead } from "../types";

interface ApiGrade {
  id: string;
  campusId: string;
  grade: string;
  shortCode: string;
  displayOrder: number;
  subjects: { id: string; name: string; icon: string }[];
  feeStructure: FeeHead[];
}

function mapGrade(g: ApiGrade): GradeSubjectFeeConfig {
  return { id: g.id, campusId: g.campusId, grade: g.grade, shortCode: g.shortCode, displayOrder: g.displayOrder, subjects: g.subjects, feeStructure: g.feeStructure };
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
