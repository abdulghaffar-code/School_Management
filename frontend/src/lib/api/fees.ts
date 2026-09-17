import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";
import { formatDisplayDate } from "../format";
import type { MonthlyFeeRecord } from "../types";

interface ApiMonthlyFeeRecord {
  month: string;
  amount: number;
  status: "PAID" | "PENDING" | "OVERDUE";
  paidOn?: string;
  method?: string;
  paidAmount: number;
}

function mapRecord(r: ApiMonthlyFeeRecord): MonthlyFeeRecord {
  return {
    month: r.month,
    amount: r.amount,
    status: r.status === "PAID" ? "Paid" : r.status === "OVERDUE" ? "Overdue" : "Pending",
    paidOn: r.paidOn ? formatDisplayDate(r.paidOn) : undefined,
    method: r.method,
    paidAmount: Number(r.paidAmount ?? 0),
  };
}

export function useStudentFeeHistory(studentId: string | null) {
  return useQuery({
    queryKey: ["students", studentId, "fee-history"],
    queryFn: () => apiFetch<ApiMonthlyFeeRecord[]>(`/students/${studentId}/fee-history`).then((rows) => rows.map(mapRecord)),
    enabled: !!studentId,
  });
}

interface ApiTransaction {
  id: string;
  displayId: string;
  studentId: string;
  studentName: string;
  amount: number;
  date: string;
  method: string;
  status: "SUCCESS" | "PENDING" | "FAILED" | "REVERSED";
  items: { label: string; amount: number }[];
  reversalOfTransactionId: string | null;
}

const TXN_STATUS_LABEL: Record<ApiTransaction["status"], string> = {
  SUCCESS: "Success",
  PENDING: "Pending",
  FAILED: "Failed",
  REVERSED: "Reversed",
};

export interface Transaction extends Omit<ApiTransaction, "status"> {
  status: string;
}

function mapTxn(t: ApiTransaction): Transaction {
  return { ...t, status: TXN_STATUS_LABEL[t.status] };
}

export function useTransactions(query: { studentId?: string; campusId?: string; status?: string } = {}) {
  return useQuery({
    queryKey: ["transactions", query],
    queryFn: () => apiFetch<ApiTransaction[]>("/fees/transactions", { query: { pageSize: 100, ...query } }).then((rows) => rows.map(mapTxn)),
  });
}

/** One student's full payment transaction history — backs the "Payment
 * History" table on the student profile's Fee tab. Not paginated client-
 * side; the backend caps at pageSize anyway and a single student rarely
 * accrues enough receipts to matter. */
export function useStudentTransactions(studentId: string | null) {
  return useQuery({
    queryKey: ["transactions", { studentId }],
    queryFn: () => apiFetch<ApiTransaction[]>("/fees/transactions", { query: { studentId: studentId ?? undefined, pageSize: 100 } }).then((rows) => rows.map(mapTxn)),
    enabled: !!studentId,
  });
}

export function useTransaction(id: string | null) {
  return useQuery({
    queryKey: ["transactions", id],
    queryFn: () => apiFetch<ApiTransaction>(`/fees/transactions/${id}`).then(mapTxn),
    enabled: !!id,
  });
}

/** The logged-in student's own transactions, or — for a parent — any one
 * child's (pass that child's id). Backs "Recent Receipts" on the student
 * and parent Fees pages. */
export function useMyFeeTransactions(studentId?: string) {
  return useQuery({
    queryKey: ["students", "my-fee-transactions", studentId],
    queryFn: () => apiFetch<ApiTransaction[]>("/students/my-fee-transactions", { query: { studentId } }).then((rows) => rows.map(mapTxn)),
  });
}

export function useMyFeeTransaction(id: string | null) {
  return useQuery({
    queryKey: ["students", "my-fee-transactions", "detail", id],
    queryFn: () => apiFetch<ApiTransaction>(`/students/my-fee-transactions/${id}`).then(mapTxn),
    enabled: !!id,
  });
}

export function useReverseTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<ApiTransaction>(`/fees/transactions/${id}/reverse`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["students"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useRecordPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { studentId: string; amount: number; method: string }) =>
      apiFetch<ApiTransaction>("/fees/transactions", { method: "POST", body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["students"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useFeeOverview(campusId?: string) {
  return useQuery({
    queryKey: ["fees", "overview", campusId],
    queryFn: () =>
      apiFetch<{ totalMonthlyRevenue: number; pendingFees: number; todaysCollection: number; todaysTransactionCount: number }>(
        "/fees/overview",
        { query: { campusId } },
      ),
  });
}

export function useCollectionTrend(campusId?: string) {
  return useQuery({
    queryKey: ["fees", "collection-trend", campusId],
    queryFn: () => apiFetch<{ month: string; revenue: number }[]>("/fees/collection-trend", { query: { campusId } }),
  });
}
