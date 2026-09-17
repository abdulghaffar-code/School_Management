import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import { formatDisplayDate } from "../format";
import type { MonthlySalaryRecord } from "../types";

type ApiSalaryStatus = "PAID" | "PARTIALLY_PAID" | "PENDING";
const STATUS_LABEL: Record<ApiSalaryStatus, MonthlySalaryRecord["status"]> = {
  PAID: "Paid",
  PARTIALLY_PAID: "Partially Paid",
  PENDING: "Pending",
};

export interface ApiSalaryPayment {
  id: string;
  amount: number;
  method: string;
  paidAt: string;
  recordedBy?: string | null;
}

interface ApiMonthlySalaryRecord {
  id: string;
  month: string;
  periodYear: number;
  periodMonth: number;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  status: ApiSalaryStatus;
  paidOn?: string;
  paidDay?: string;
  paidTime?: string;
  payments: ApiSalaryPayment[];
}

function mapRecord(r: ApiMonthlySalaryRecord): MonthlySalaryRecord {
  return {
    ...r,
    status: STATUS_LABEL[r.status],
    paidOn: r.paidOn ? formatDisplayDate(r.paidOn) : undefined,
    payments: r.payments.map((p) => ({ ...p, amount: Number(p.amount), paidAt: formatDisplayDate(p.paidAt) })),
  };
}

/** A teacher's full monthly salary ledger — used by both their profile
 * page's Salary tab and the Salary Management page's per-teacher history
 * dropdown, so the two stay identical by construction. */
export function useTeacherSalaryHistory(teacherId: string) {
  return useQuery({
    queryKey: ["teachers", teacherId, "salary-history"],
    queryFn: () => apiFetch<ApiMonthlySalaryRecord[]>(`/teachers/${teacherId}/salary-history`).then((rows) => rows.map(mapRecord)),
    enabled: !!teacherId,
  });
}

export interface TeacherSalaryHistoryYear {
  year: number;
  months: MonthlySalaryRecord[];
}

/** A teacher's COMPLETE monthly salary ledger, grouped by year — bounded
 * server-side to at most 5 years back (or their real joining date, if more
 * recent). Used by the teacher profile's Salary tab and the Salary
 * Management dropdown's "View Details" destination. */
export function useFullTeacherSalaryHistory(teacherId: string) {
  return useQuery({
    queryKey: ["teachers", teacherId, "salary-history", "full"],
    queryFn: () =>
      apiFetch<{ year: number; months: ApiMonthlySalaryRecord[] }[]>(`/teachers/${teacherId}/salary-history`, { query: { full: "true" } }).then(
        (years) => years.map((y) => ({ year: y.year, months: y.months.map(mapRecord) })),
      ),
    enabled: !!teacherId,
  });
}

/** The logged-in teacher's own monthly payroll ledger — backs the "My
 * Salary" self-service page. No teacherId needed: resolved server-side
 * from the caller's own account. */
export function useMySalaryHistory() {
  return useQuery({
    queryKey: ["teachers", "me", "salary-history"],
    queryFn: () => apiFetch<ApiMonthlySalaryRecord[]>("/teachers/me/salary-history").then((rows) => rows.map(mapRecord)),
  });
}

export interface SalaryReceipt extends MonthlySalaryRecord {
  teacherName: string;
  employeeId: string;
  periodLabel: string;
  method?: string;
}

interface ApiSalaryReceipt extends Omit<ApiMonthlySalaryRecord, "status"> {
  teacherName: string;
  employeeId: string;
  periodLabel: string;
  method?: string;
  status: ApiSalaryStatus;
}

/** One payslip record, receipt-shaped — backs the teacher's own receipt
 * page. 404s (via apiFetch throwing) if the record isn't the caller's own. */
export function useMySalaryRecord(recordId: string | null) {
  return useQuery({
    queryKey: ["teachers", "me", "salary-history", recordId],
    queryFn: () =>
      apiFetch<ApiSalaryReceipt>(`/teachers/me/salary-history/${recordId}`).then(
        (r): SalaryReceipt => ({ ...r, status: STATUS_LABEL[r.status], paidOn: r.paidOn ? formatDisplayDate(r.paidOn) : undefined }),
      ),
    enabled: !!recordId,
  });
}

export interface SalaryAmountChange {
  changedAt: string;
  oldAmount: number;
  newAmount: number;
}

/** Timeline of when a teacher's base monthly salary *rate* itself changed
 * (as opposed to the month-by-month payment ledger) — sourced from the
 * audit log's before/after snapshots on teacher updates. */
export function useTeacherSalaryAmountHistory(teacherId: string) {
  return useQuery({
    queryKey: ["teachers", teacherId, "salary-amount-history"],
    queryFn: () => apiFetch<SalaryAmountChange[]>(`/teachers/${teacherId}/salary-amount-history`),
    enabled: !!teacherId,
  });
}

interface ApiSalaryRecord {
  id: string;
  teacherId: string;
  teacherName: string;
  campusId: string;
  periodYear: number;
  periodMonth: number;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  status: ApiSalaryStatus;
  payments: ApiSalaryPayment[];
}

export function useSalaryRecords(query: { teacherId?: string; campusId?: string; status?: string; page?: number; pageSize?: number } = {}) {
  return useQuery({
    queryKey: ["salaries", query],
    queryFn: () => apiFetch<ApiSalaryRecord[]>("/salaries", { query: { pageSize: 100, ...query } }),
  });
}

export function usePaySalary() {
  const queryClient = useQueryClient();
  return useMutation({
    // amount is optional — the backend pays the full remaining balance
    // when it's omitted, and records a partial payment (status becomes
    // Partially Paid) when a smaller amount is sent.
    mutationFn: ({ recordId, amount, method }: { recordId: string; amount?: number; method: string }) =>
      apiFetch<ApiSalaryRecord>(`/salaries/${recordId}/pay`, { method: "POST", body: { amount, method } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["salaries"] });
      // Paying also flips the teacher's own cached salaryStatus, and its
      // salary-history ledger for whichever month this record was.
      queryClient.invalidateQueries({ queryKey: ["teachers"] });
    },
  });
}

export interface PayAllSummary {
  periodYear: number;
  periodMonth: number;
  method: string;
  paidCount: number;
  skippedCount: number;
  totalAmount: number;
  previewCount: number;
  previewTotal: number;
}

/** Bulk "Pay All" — pays every pending/partially-paid current-month
 * salary in one backend transaction; returns a summary of what happened. */
export function usePayAllSalaries() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ method }: { method: string }) =>
      apiFetch<PayAllSummary>("/salaries/pay-all", { method: "POST", body: { method } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["salaries"] });
      queryClient.invalidateQueries({ queryKey: ["teachers"] });
    },
  });
}

export interface SalaryOverviewRow {
  teacherId: string;
  teacherName: string;
  employeeId: string;
  department: string;
  photoSeed: string;
  recordId: string;
  periodYear: number;
  periodMonth: number;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  status: MonthlySalaryRecord["status"];
  paidOn?: string;
  method?: string;
  totalOwed: number;
}

/** One row per active/on-leave teacher for the current payroll month —
 * the "Salary Management" overview table. Ensures a current-month record
 * exists for every teacher, so nobody is silently missing before their
 * first-ever payment. */
export function useSalaryOverview(campusId?: string) {
  return useQuery({
    queryKey: ["salaries", "overview", campusId],
    queryFn: () =>
      apiFetch<(Omit<SalaryOverviewRow, "paidOn" | "status"> & { paidOn: string | null; status: ApiSalaryStatus })[]>("/salaries/overview", {
        query: { campusId },
      }).then((rows) => rows.map((r) => ({ ...r, status: STATUS_LABEL[r.status], paidOn: r.paidOn ? formatDisplayDate(r.paidOn) : undefined }))),
  });
}
