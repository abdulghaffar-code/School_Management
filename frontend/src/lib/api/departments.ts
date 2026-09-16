import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import type { Department } from "../types";

interface ApiDepartment {
  id: string;
  name: string;
  code: string;
  headTeacherId: string | null;
  headName: string | null;
  headPhotoSeed: string | null;
  staffCount: number;
  description: string;
}

function mapDepartment(d: ApiDepartment): Department {
  return {
    id: d.id,
    name: d.name,
    code: d.code,
    headTeacherId: d.headTeacherId ?? undefined,
    headName: d.headName ?? "Unassigned",
    headPhotoSeed: d.headPhotoSeed ?? d.name,
    staffCount: d.staffCount,
    description: d.description,
  };
}

export interface DepartmentInput {
  name: string;
  code: string;
  description: string;
  headTeacherId?: string | null;
}

async function fetchDepartments(): Promise<Department[]> {
  const rows = await apiFetch<ApiDepartment[]>("/departments");
  return rows.map(mapDepartment);
}

export function useDepartments() {
  return useQuery({ queryKey: ["departments"], queryFn: fetchDepartments });
}

export function useCreateDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: DepartmentInput) => apiFetch<ApiDepartment>("/departments", { method: "POST", body: input }).then(mapDepartment),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["departments"] }),
  });
}

export function useUpdateDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<DepartmentInput> }) =>
      apiFetch<ApiDepartment>(`/departments/${id}`, { method: "PATCH", body: input }).then(mapDepartment),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["departments"] }),
  });
}

export function useDeleteDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/departments/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["departments"] }),
  });
}
