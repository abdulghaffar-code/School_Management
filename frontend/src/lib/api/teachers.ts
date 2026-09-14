import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import type { Teacher } from "../types";

interface ApiTeacher {
  id: string;
  employeeId: string;
  name: string;
  gender: "MALE" | "FEMALE" | null;
  departmentId: string;
  department?: string;
  joiningDate: string;
  contact: string;
  email: string;
  campusId: string;
  status: "ACTIVE" | "ON_LEAVE" | "ARCHIVED";
  salaryStatus: "PAID" | "PENDING";
  salaryAmount: number;
  subjects: string[];
  photoSeed: string;
  roleId: string | null;
  userId: string | null;
}

const STATUS_MAP: Record<ApiTeacher["status"], Teacher["status"]> = {
  ACTIVE: "Active",
  ON_LEAVE: "On Leave",
  ARCHIVED: "Active", // archived teachers are excluded from the list by default; this is a defensive fallback only
};

function mapTeacher(t: ApiTeacher): Teacher {
  return {
    id: t.id,
    employeeId: t.employeeId,
    name: t.name,
    gender: t.gender === "MALE" ? "Male" : t.gender === "FEMALE" ? "Female" : undefined,
    department: t.department ?? "",
    joiningDate: t.joiningDate,
    contact: t.contact,
    email: t.email,
    roleId: t.roleId ?? undefined,
    campusId: t.campusId,
    status: STATUS_MAP[t.status],
    salaryStatus: t.salaryStatus === "PAID" ? "Paid" : "Pending",
    salaryAmount: t.salaryAmount,
    attendanceRate: 0, // not returned by the list endpoint — see useTeacherAttendanceSummary for a specific teacher's real rate
    subjects: t.subjects,
    photoSeed: t.photoSeed,
    userId: t.userId ?? undefined,
  };
}

export interface TeacherInput {
  name: string;
  gender: "MALE" | "FEMALE";
  departmentId: string;
  campusId: string;
  joiningDate?: string;
  teacherContact?: string;
  teacherEmail?: string;
  subjects?: string[];
  salaryAmount?: number;
  roleId: string;
  status?: "ACTIVE" | "ON_LEAVE";
}

async function fetchTeachers(query: { campusId?: string } = {}): Promise<Teacher[]> {
  const rows = await apiFetch<ApiTeacher[]>("/teachers", { query: { pageSize: 100, ...query } });
  return rows.map(mapTeacher);
}

export function useTeachers(query: { campusId?: string } = {}, opts: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: ["teachers", query], queryFn: () => fetchTeachers(query), enabled: opts.enabled ?? true });
}

export function useTeacher(id: string | null) {
  return useQuery({
    queryKey: ["teachers", id],
    queryFn: () => apiFetch<ApiTeacher>(`/teachers/${id}`).then(mapTeacher),
    enabled: !!id,
  });
}

export function useMyTeacherRecord() {
  return useQuery({ queryKey: ["teachers", "me"], queryFn: () => apiFetch<ApiTeacher>("/teachers/me").then(mapTeacher) });
}

export interface CreateTeacherResult {
  teacher: Teacher;
  credentials: { label: string; email: string; roleName: string; password: string }[];
  emailAttempted: boolean;
}

export function useCreateTeacher() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TeacherInput) =>
      apiFetch<{ teacher: ApiTeacher; credentials: CreateTeacherResult["credentials"]; emailAttempted: boolean }>("/teachers", {
        method: "POST",
        body: input,
      }).then((res) => ({ teacher: mapTeacher(res.teacher), credentials: res.credentials, emailAttempted: res.emailAttempted })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["teachers"] }),
  });
}

export function useUpdateTeacher() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<TeacherInput> }) =>
      apiFetch<ApiTeacher>(`/teachers/${id}`, { method: "PATCH", body: input }).then(mapTeacher),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["teachers"] }),
  });
}

export function useTransferTeacherCampus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, targetCampusId }: { id: string; targetCampusId: string }) =>
      apiFetch<ApiTeacher>(`/teachers/${id}/transfer-campus`, { method: "POST", body: { targetCampusId } }).then(mapTeacher),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["teachers"] }),
  });
}

export function useArchiveTeacher() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<ApiTeacher>(`/teachers/${id}/archive`, { method: "PATCH" }).then(mapTeacher),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["teachers"] }),
  });
}
