import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import type { Holiday } from "../types";

interface ApiHoliday {
  id: string;
  date: string;
  name: string;
  description: string | null;
}

function mapHoliday(h: ApiHoliday): Holiday {
  return { id: h.id, date: h.date.slice(0, 10), name: h.name, description: h.description ?? undefined };
}

export interface HolidayInput {
  date: string; // YYYY-MM-DD
  name: string;
  description?: string;
}

async function fetchHolidays(): Promise<Holiday[]> {
  const rows = await apiFetch<ApiHoliday[]>("/holidays");
  return rows.map(mapHoliday).sort((a, b) => a.date.localeCompare(b.date));
}

/** Every calendar holiday, school-wide — used both by the Settings →
 * Holidays management page and by any attendance-marking calendar that
 * needs to disable holiday dates. */
export function useHolidays() {
  return useQuery({ queryKey: ["holidays"], queryFn: fetchHolidays });
}

export function useCreateHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: HolidayInput) => apiFetch<ApiHoliday>("/holidays", { method: "POST", body: input }).then(mapHoliday),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["holidays"] }),
  });
}

export function useUpdateHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<HolidayInput> }) =>
      apiFetch<ApiHoliday>(`/holidays/${id}`, { method: "PATCH", body: input }).then(mapHoliday),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["holidays"] }),
  });
}

export function useDeleteHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/holidays/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["holidays"] }),
  });
}
