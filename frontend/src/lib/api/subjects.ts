import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";

export interface ApiSubject {
  id: string;
  name: string;
  icon: string;
}

export function useSubjects() {
  return useQuery({ queryKey: ["subjects"], queryFn: () => apiFetch<ApiSubject[]>("/subjects") });
}

export function useCreateSubject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; icon: string }) => apiFetch<ApiSubject>("/subjects", { method: "POST", body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["subjects"] }),
  });
}

/** Looks up a subject's icon by name from an already-fetched subjects list,
 * falling back to a generic book icon for a subject not yet in the catalog
 * (e.g. one only referenced via a teacher's free-text subjects field). */
export function iconForSubject(subjects: ApiSubject[], name: string): string {
  return subjects.find((s) => s.name === name)?.icon ?? "book";
}
