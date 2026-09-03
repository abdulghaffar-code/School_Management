import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import type { GradeSubjectFeeConfig, FeeHead } from "../types";

interface ApiGrade {
  id: string;
  grade: string;
  shortCode: string;
  displayOrder: number;
  subjects: { id: string; name: string; icon: string }[];
  feeStructure: FeeHead[];
}

function mapGrade(g: ApiGrade): GradeSubjectFeeConfig {
  return { id: g.id, grade: g.grade, displayOrder: g.displayOrder, subjects: g.subjects, feeStructure: g.feeStructure };
}

export function useGrades() {
  return useQuery({ queryKey: ["grades"], queryFn: () => apiFetch<ApiGrade[]>("/grades").then((rows) => rows.map(mapGrade)) });
}

export interface GradeInput {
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
