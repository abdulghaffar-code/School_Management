import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import { formatDisplayDate } from "../format";

export interface DashboardOverview {
  counts: { students: number; teachers: number; classSections: number; campuses: number };
  fee: { totalMonthlyRevenue: number; pendingFees: number; todaysCollection: number; todaysTransactionCount: number };
  revenueTrend: { month: string; revenue: number }[];
  expensesThisMonth: number;
  attendance: {
    studentAttendanceRate: number | null;
    teacherAttendanceRate: number | null;
    studentsMarkedToday: number;
    teachersMarkedToday: number;
  };
  salary: { paidThisMonth: number; pendingThisMonth: number };
  recentActivity: ApiActivityEntry[];
  alerts: ApiAlert[];
}

export interface ApiActivityEntry {
  id: string;
  title: string;
  detail: string;
  status: "SUCCESS" | "PROCESSED" | "FAILED";
  icon: string;
  relatedStudentId: string | null;
  relatedTeacherId: string | null;
  relatedClassSectionId: string | null;
  relatedTransactionId: string | null;
  relatedBroadcastId: string | null;
  createdAt: string;
}

export interface ApiAlert {
  id: string;
  type: string;
  severity: "high" | "medium";
  title: string;
  detail: string;
  createdAt: string;
}

const STATUS_LABEL: Record<ApiActivityEntry["status"], "Success" | "Processed" | "Failed"> = {
  SUCCESS: "Success",
  PROCESSED: "Processed",
  FAILED: "Failed",
};

/** Derives the click-through destination for an activity feed row from
 * whichever `related*` id is populated (see the backend's exclusive-arc
 * design in ActivityLogEntry) — mirrors the old mock data's per-entry
 * `href`, just computed instead of hand-authored. */
function hrefForActivity(entry: ApiActivityEntry): string | undefined {
  if (entry.relatedStudentId) return `/super-admin/students/${entry.relatedStudentId}`;
  if (entry.relatedTeacherId) return `/super-admin/teachers/${entry.relatedTeacherId}`;
  if (entry.relatedTransactionId) return `/super-admin/fee/${entry.relatedTransactionId}`;
  return undefined;
}

export function mapActivity(entry: ApiActivityEntry) {
  return {
    id: entry.id,
    title: entry.title,
    detail: entry.detail,
    time: formatDisplayDate(entry.createdAt),
    status: STATUS_LABEL[entry.status],
    icon: entry.icon,
    href: hrefForActivity(entry),
  };
}

export function useDashboardOverview(campusId?: string) {
  return useQuery({
    queryKey: ["dashboard", "overview", campusId],
    queryFn: () => apiFetch<DashboardOverview>("/dashboard/overview", { query: { campusId } }),
  });
}

export function useActivityFeed(campusId?: string) {
  return useQuery({
    queryKey: ["dashboard", "activity", campusId],
    queryFn: () =>
      apiFetch<ApiActivityEntry[]>("/dashboard/activity", { query: { pageSize: 50, campusId } }).then((rows) => rows.map(mapActivity)),
  });
}

export function useAlerts(campusId?: string) {
  return useQuery({
    queryKey: ["dashboard", "alerts", campusId],
    queryFn: () => apiFetch<ApiAlert[]>("/dashboard/alerts", { query: { campusId } }),
  });
}

export function useFeeStatusBreakdown(campusId?: string) {
  return useQuery({
    queryKey: ["fees", "status-breakdown", campusId],
    queryFn: () => apiFetch<{ label: string; value: number }[]>("/fees/status-breakdown", { query: { campusId } }),
  });
}
