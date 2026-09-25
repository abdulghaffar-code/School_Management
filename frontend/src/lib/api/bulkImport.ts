import { useMutation, useQueryClient } from "@tanstack/react-query";
import { API_BASE_URL, ApiError, apiFetchMultipart } from "../api-client";

export interface BulkImportFailure {
  row: number;
  name: string;
  error: string;
}

export interface BulkImportCreatedStudent {
  row: number;
  id: string;
  displayId: string;
  name: string;
}

export interface BulkImportCreatedTeacher {
  row: number;
  id: string;
  employeeId: string;
  name: string;
}

export interface BulkImportResult<TCreated> {
  summary: { total: number; created: number; failed: number };
  created: TCreated[];
  failed: BulkImportFailure[];
}

/** Fetches the generated .xlsx template and triggers a browser download —
 * a plain async function, not a react-query hook, since this is a
 * GET-and-save action rather than data the UI reads or a mutation that
 * changes server state. `kind` picks the workbook: "students" and
 * "teachers" download a single-entity template (what each section's page
 * hands its staff), omitted keeps the legacy combined file. */
export async function downloadImportTemplate(kind?: "students" | "teachers"): Promise<void> {
  const query = kind ? `?kind=${kind}` : "";
  const res = await fetch(`${API_BASE_URL}/bulk-import/template${query}`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) {
    throw new ApiError(res.status, "Unable to download the import template. Please try again.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = kind === "students" ? "EWE-Students-Import-Template.xlsx" : kind === "teachers" ? "EWE-Teachers-Import-Template.xlsx" : "EWE-Bulk-Import-Template.xlsx";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function useImportStudents() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return apiFetchMultipart<BulkImportResult<BulkImportCreatedStudent>>("/bulk-import/students", formData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["students"] });
      queryClient.invalidateQueries({ queryKey: ["class-sections"] });
      queryClient.invalidateQueries({ queryKey: ["grades"] });
    },
  });
}

export function useImportTeachers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return apiFetchMultipart<BulkImportResult<BulkImportCreatedTeacher>>("/bulk-import/teachers", formData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teachers"] });
      queryClient.invalidateQueries({ queryKey: ["departments"] });
    },
  });
}
