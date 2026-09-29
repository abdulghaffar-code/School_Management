import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import type { Student, FeeHead } from "../types";

interface ApiStudent {
  id: string;
  displayId: string;
  rollNo: string;
  name: string;
  gender: "MALE" | "FEMALE";
  dob: string;
  enrollmentDate: string;
  classSectionId: string;
  className: string;
  guardianName: string;
  contact: string;
  email: string | null;
  studentContact: string | null;
  studentEmail: string | null;
  campusId: string;
  feeStatus: "PAID" | "PENDING" | "OVERDUE";
  status: "ACTIVE" | "TRANSFERRED" | "GRADUATED" | "ARCHIVED";
  photoSeed: string;
  customFeeStructure: FeeHead[];
  userId: string | null;
  guardianUserId: string | null;
}

const STUDENT_STATUS_LABEL: Record<ApiStudent["status"], Student["status"]> = {
  ACTIVE: "Active",
  TRANSFERRED: "Transferred",
  GRADUATED: "Graduated",
  ARCHIVED: "Archived",
};

function mapStudent(s: ApiStudent): Student & { userId?: string; guardianUserId?: string } {
  return {
    id: s.id,
    displayId: s.displayId,
    rollNo: s.rollNo,
    name: s.name,
    gender: s.gender === "MALE" ? "Male" : "Female",
    dob: s.dob,
    enrollmentDate: s.enrollmentDate,
    classId: s.classSectionId,
    className: s.className,
    guardianName: s.guardianName,
    contact: s.contact,
    email: s.email ?? "",
    studentContact: s.studentContact ?? undefined,
    studentEmail: s.studentEmail ?? undefined,
    campusId: s.campusId,
    feeStatus: s.feeStatus === "PAID" ? "Paid" : s.feeStatus === "OVERDUE" ? "Overdue" : "Pending",
    customFeeStructure: s.customFeeStructure,
    attendanceRate: 0, // not returned by the list/detail endpoints — see useStudentAttendanceSummary for a real rate
    photoSeed: s.photoSeed,
    userId: s.userId ?? undefined,
    guardianUserId: s.guardianUserId ?? undefined,
    status: STUDENT_STATUS_LABEL[s.status],
  };
}

export function useStudents(query: { classSectionId?: string; campusId?: string; feeStatus?: string; status?: ApiStudent["status"] } = {}) {
  return useQuery({
    queryKey: ["students", query],
    queryFn: () => apiFetch<ApiStudent[]>("/students", { query: { pageSize: 100, ...query } }).then((rows) => rows.map(mapStudent)),
  });
}

/** Every enrolled student across a set of class sections, fetched in
 * parallel — used for a teacher's "My Students" list, which spans every
 * class they teach rather than just one. */
export function useStudentsForClassSections(classSectionIds: string[]) {
  return useQueries({
    queries: classSectionIds.map((classSectionId) => ({
      queryKey: ["students", { classSectionId }],
      queryFn: () => apiFetch<ApiStudent[]>("/students", { query: { pageSize: 100, classSectionId } }).then((rows) => rows.map(mapStudent)),
    })),
  });
}

export function useStudent(id: string | null) {
  return useQuery({
    queryKey: ["students", "detail", id],
    queryFn: () => apiFetch<ApiStudent>(`/students/${id}`).then(mapStudent),
    enabled: !!id,
  });
}

export function useMyStudentRecord() {
  return useQuery({ queryKey: ["students", "me"], queryFn: () => apiFetch<ApiStudent>("/students/me").then(mapStudent) });
}

export function useMyChildren() {
  return useQuery({
    queryKey: ["students", "my-children"],
    queryFn: () => apiFetch<ApiStudent[]>("/students/my-children").then((rows) => rows.map(mapStudent)),
  });
}

export interface StudentInput {
  name: string;
  gender: "MALE" | "FEMALE";
  dob?: string;
  /** ISO date (YYYY-MM-DD) the student joined — gates attendance-roster
   * visibility (never shown for a date before joining). Omitted = today. */
  enrollmentDate?: string;
  studentContact?: string;
  studentEmail?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  campusId: string;
  classSectionId: string;
  rollNo?: string;
  /** Ignored by the backend — portal roles are fixed server-side
   * (student/parent). Kept optional only for older callers. */
  roleId?: string;
}

export interface CreateStudentResult {
  student: Student;
  credentials: { label: string; email: string; roleName: string; password: string }[];
  emailAttempted: boolean;
}

export function useCreateStudent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: StudentInput) =>
      apiFetch<{ student: ApiStudent; credentials: CreateStudentResult["credentials"]; emailAttempted: boolean }>("/students", {
        method: "POST",
        body: input,
      }).then((res) => ({ student: mapStudent(res.student), credentials: res.credentials, emailAttempted: res.emailAttempted })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
}

export interface StudentUpdateInput {
  name?: string;
  dob?: string;
  gender?: "MALE" | "FEMALE";
  guardianName?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  campusId?: string;
  classSectionId?: string;
  rollNo?: string;
  studentContact?: string;
  studentEmail?: string;
  enrollmentDate?: string;
}

export function useUpdateStudent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: StudentUpdateInput }) =>
      apiFetch<ApiStudent>(`/students/${id}`, { method: "PATCH", body: input }).then(mapStudent),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
}

export function useMigrateStudents() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ studentIds, targetClassSectionId }: { studentIds: string[]; targetClassSectionId: string }) =>
      apiFetch<ApiStudent[]>("/students/migrate", { method: "POST", body: { studentIds, targetClassSectionId } }).then((rows) => rows.map(mapStudent)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
}

export type MigrationGroup =
  | { type: "PROMOTE"; studentIds: string[]; targetClassSectionId: string }
  | { type: "GRADUATE"; studentIds: string[] };

/** Runs a whole batch of promotions/graduations in one atomic call — the
 * annual "move every class up a grade" operation, built from one group per
 * distinct target (or one combined group for everyone graduating). */
export function useMigrateStudentsBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (groups: MigrationGroup[]) =>
      apiFetch<{ promoted: number; graduated: number }>("/students/migrate-batch", { method: "POST", body: { groups } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
}

export function useTransferStudentCampus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, targetCampusId, targetClassSectionId }: { id: string; targetCampusId: string; targetClassSectionId: string }) =>
      apiFetch<ApiStudent>(`/students/${id}/transfer-campus`, { method: "POST", body: { targetCampusId, targetClassSectionId } }).then(mapStudent),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
}

export function useArchiveStudent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: "TRANSFERRED" | "GRADUATED" | "ARCHIVED"; reason?: string }) =>
      apiFetch<ApiStudent>(`/students/${id}/archive`, { method: "PATCH", body: { status, reason } }).then(mapStudent),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
}

/** Reverse of archive — reactivates a graduated/transferred/archived
 * student (and reinstates their suspended portal login). */
export function useUnarchiveStudent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<ApiStudent>(`/students/${id}/unarchive`, { method: "PATCH" }).then(mapStudent),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
}

export interface StudentDeletionSummary {
  name: string;
  displayId: string;
  status: string;
  feeTransactionCount: number;
  feeTransactionTotal: number;
  attendanceRecordCount: number;
  fileCount: number;
  hasLoginAccount: boolean;
}

/** Super-Admin-only preview of exactly what a permanent delete would erase
 * — shown before the irreversible action, never used to drive any other
 * UI. Only ever meaningful for a non-Active (graduated/transferred/
 * archived) student; the backend rejects it otherwise. */
export function useDeletionSummary(studentId: string | null) {
  return useQuery({
    queryKey: ["students", studentId, "deletion-summary"],
    queryFn: () => apiFetch<StudentDeletionSummary>(`/students/${studentId}/deletion-summary`),
    enabled: !!studentId,
  });
}

/** Genuinely, irreversibly deletes a student and every fee/attendance
 * record tied to them — the Super-Admin-only escape hatch for old records
 * that archival alone doesn't clear away. See permanentlyDeleteStudent in
 * the backend for exactly what this removes. */
export function useDeleteStudentPermanently() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/students/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
}

export function useEffectiveFee(studentId: string | null) {
  return useQuery({
    queryKey: ["students", studentId, "effective-fee"],
    queryFn: () => apiFetch<{ feeStructure: FeeHead[]; total: number; isCustom: boolean }>(`/students/${studentId}/effective-fee`),
    enabled: !!studentId,
  });
}

export function useSetFeeOverride() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, feeHeads }: { id: string; feeHeads: { label: string; amount: number }[] }) =>
      apiFetch(`/students/${id}/fee-override`, { method: "PUT", body: { feeHeads } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
}
