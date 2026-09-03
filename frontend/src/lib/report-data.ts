import { apiFetch } from "./api-client";
import { formatDisplayDate } from "./format";
import type { ReportSection } from "./export";

export const reportModules = [
  { id: "financial", label: "Financial Summary" },
  { id: "attendance", label: "Attendance Logs" },
  { id: "fee", label: "Fee Collection" },
  { id: "salaries", label: "Teacher Salaries" },
] as const;

export type ReportModuleId = (typeof reportModules)[number]["id"];
export type ReportDateRange = "this-month" | "last-month" | "this-term" | "this-year";

export const REPORT_DATE_RANGES: { id: ReportDateRange; label: string }[] = [
  { id: "this-month", label: "This Month" },
  { id: "last-month", label: "Last Month" },
  { id: "this-term", label: "This Term" },
  { id: "this-year", label: "This Year" },
];

/** How many trailing months of the report-service's monthly series to
 * request for a given UI date range. "last-month" over-fetches by one
 * and drops the current month below, since the service only anchors at
 * "now" with no offset parameter. */
function monthsBackFor(range: ReportDateRange): number {
  switch (range) {
    case "this-month":
      return 1;
    case "last-month":
      return 2;
    case "this-term":
      return 6;
    case "this-year":
      return 12;
  }
}

/** The [start, end) window a date range resolves to, for filtering raw
 * transaction/salary lists (which aren't pre-aggregated by month). */
function windowFor(range: ReportDateRange): { start: Date; end: Date } {
  const now = new Date();
  const monthStart = (offset: number) => new Date(now.getFullYear(), now.getMonth() + offset, 1);
  switch (range) {
    case "this-month":
      return { start: monthStart(0), end: monthStart(1) };
    case "last-month":
      return { start: monthStart(-1), end: monthStart(0) };
    case "this-term":
      return { start: monthStart(-5), end: monthStart(1) };
    case "this-year":
      return { start: monthStart(-11), end: monthStart(1) };
  }
}

interface FinancialSummaryRow {
  month: string;
  revenue: number;
  expenses: number;
  salaries: number;
  net: number;
}

interface AttendanceSummaryRow {
  month: string;
  studentAttendanceRate: number | null;
  teacherAttendanceRate: number | null;
}

export async function getFinancialSummarySection(range: ReportDateRange): Promise<ReportSection> {
  const monthsBack = monthsBackFor(range);
  const rows = await apiFetch<FinancialSummaryRow[]>("/reports/financial-summary", { query: { monthsBack } });
  const trimmed = range === "last-month" ? rows.slice(0, 1) : rows;
  return {
    title: "Financial Summary",
    headers: ["Month", "Revenue", "Expenses", "Salaries", "Net"],
    rows: trimmed.map((r) => [r.month, `PKR ${r.revenue.toLocaleString()}`, `PKR ${r.expenses.toLocaleString()}`, `PKR ${r.salaries.toLocaleString()}`, `PKR ${r.net.toLocaleString()}`]),
  };
}

export async function getAttendanceSection(range: ReportDateRange): Promise<ReportSection> {
  const monthsBack = monthsBackFor(range);
  const rows = await apiFetch<AttendanceSummaryRow[]>("/reports/attendance-summary", { query: { monthsBack } });
  const trimmed = range === "last-month" ? rows.slice(0, 1) : rows;
  return {
    title: "Attendance Overview",
    headers: ["Month", "Student Attendance %", "Teacher Attendance %"],
    rows: trimmed.map((r) => [r.month, r.studentAttendanceRate ?? "—", r.teacherAttendanceRate ?? "—"]),
  };
}

interface ApiTransactionRow {
  studentName: string;
  amount: number;
  date: string;
  method: string;
  status: string;
}

const TXN_STATUS_LABEL: Record<string, string> = { SUCCESS: "Success", PENDING: "Pending", FAILED: "Failed", REVERSED: "Reversed" };

export async function getFeeCollectionSection(range: ReportDateRange): Promise<ReportSection> {
  const { start, end } = windowFor(range);
  const rows = await apiFetch<ApiTransactionRow[]>("/fees/transactions", { query: { pageSize: 100 } });
  const filtered = rows.filter((t) => {
    const d = new Date(t.date);
    return d >= start && d < end;
  });
  return {
    title: "Fee Collection",
    headers: ["Student", "Amount", "Date", "Method", "Status"],
    rows: filtered.map((t) => [t.studentName, `PKR ${t.amount.toLocaleString()}`, formatDisplayDate(t.date), t.method, TXN_STATUS_LABEL[t.status] ?? t.status]),
  };
}

interface ApiSalaryRow {
  teacherName: string;
  periodYear: number;
  periodMonth: number;
  amount: number;
  status: string;
}

const SALARY_STATUS_LABEL: Record<string, string> = { PAID: "Paid", PENDING: "Pending" };

export async function getSalariesSection(range: ReportDateRange): Promise<ReportSection> {
  const { start, end } = windowFor(range);
  const rows = await apiFetch<ApiSalaryRow[]>("/salaries", { query: { pageSize: 100 } });
  const filtered = rows.filter((r) => {
    const d = new Date(r.periodYear, r.periodMonth - 1, 1);
    return d >= start && d < end;
  });
  return {
    title: "Teacher Salaries",
    headers: ["Teacher", "Period", "Amount", "Status"],
    rows: filtered.map((r) => [r.teacherName, `${r.periodYear}-${String(r.periodMonth).padStart(2, "0")}`, `PKR ${r.amount.toLocaleString()}`, SALARY_STATUS_LABEL[r.status] ?? r.status]),
  };
}

export async function getReportSection(moduleId: ReportModuleId, range: ReportDateRange): Promise<ReportSection> {
  switch (moduleId) {
    case "financial":
      return getFinancialSummarySection(range);
    case "attendance":
      return getAttendanceSection(range);
    case "fee":
      return getFeeCollectionSection(range);
    case "salaries":
      return getSalariesSection(range);
  }
}

export async function getReportSections(moduleIds: ReportModuleId[], range: ReportDateRange): Promise<ReportSection[]> {
  return Promise.all(moduleIds.map((id) => getReportSection(id, range)));
}
