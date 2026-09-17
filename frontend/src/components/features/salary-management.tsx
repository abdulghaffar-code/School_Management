"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { useToast, Toast } from "@/components/ui/toast";
import { useSalaryOverview, useFullTeacherSalaryHistory } from "@/lib/api/salaries";
import { PaySalaryModal } from "@/components/features/pay-salary-modal";
import { PayAllSalariesModal } from "@/components/features/pay-all-salaries-modal";
import { SetSalaryModal } from "@/components/features/set-salary-modal";
import { useActiveCampusFilter } from "@/lib/session";
import type { SalaryOverviewRow } from "@/lib/api/salaries";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** The month-by-month ledger for one teacher — mounted only while its row
 * is expanded, so a teacher's full history is fetched on demand rather
 * than eagerly for everyone in the list. `row` supplies the teacher display
 * fields (name, department, photoSeed, totalOwed) needed to build a
 * SalaryOverviewRow for the Pay modal without a second fetch. */
function TeacherSalaryHistoryRows({ teacherId, row, onPay }: { teacherId: string; row: SalaryOverviewRow; onPay: (row: SalaryOverviewRow) => void }) {
  // Full since-joining history, not just the recent window — every month
  // and every individual payment (date, time, method, who recorded it)
  // stays visible.
  const { data: years = [], isLoading } = useFullTeacherSalaryHistory(teacherId);
  // The hook returns year-grouped blocks; flatten to a single newest-first
  // month list for the table.
  const history = useMemo(() => years.flatMap((yearBlock) => yearBlock.months), [years]);
  const [expandedPaymentIds, setExpandedPaymentIds] = useState<Set<string>>(new Set());
  const togglePayments = (id: string) =>
    setExpandedPaymentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (isLoading) {
    return (
      <tr>
        <td colSpan={6} className="px-6 py-6 text-center text-sm text-muted">
          Loading salary history...
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td colSpan={6} className="bg-slate-50 px-6 py-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Complete Salary History — every month, every payment</p>
          <Link
            href={`/super-admin/teachers/${teacherId}?tab=salary`}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
          >
            View Details
            <Icon name="arrow-right" size={13} />
          </Link>
        </div>
        <div className="overflow-hidden rounded-lg border border-border bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                <th className="px-4 py-2">Month</th>
                <th className="px-4 py-2">Amount</th>
                <th className="px-4 py-2">Paid</th>
                <th className="px-4 py-2">Remaining</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Last Paid</th>
                <th className="px-4 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {history.map((record) => (
                <Fragment key={record.month}>
                <tr className="border-b border-border">
                  <td className="px-4 py-2.5 font-medium text-navy-900">{record.month}</td>
                  <td className="px-4 py-2.5">PKR {record.amount.toLocaleString()}</td>
                  <td className="px-4 py-2.5 text-good">{record.paidAmount > 0 ? `PKR ${record.paidAmount.toLocaleString()}` : "—"}</td>
                  <td className="px-4 py-2.5">
                    {record.remainingAmount > 0 ? (
                      <span className="font-semibold text-critical">PKR {record.remainingAmount.toLocaleString()}</span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone={feeStatusTone(record.status)}>{record.status}</Badge>
                  </td>
                  {/* When the month was last paid — the detail users kept
                   * asking for on top of the Paid total. */}
                  <td className="px-4 py-2.5 text-xs text-muted">
                    {record.payments.length > 0 ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePayments(record.id);
                        }}
                        className="inline-flex items-center gap-1.5 font-medium text-navy-900 hover:text-brand-600"
                        aria-label={`${expandedPaymentIds.has(record.id) ? "Hide" : "Show"} all payments for ${record.month}`}
                      >
                        {record.paidOn}
                        {record.payments.length > 1 && (
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-muted">
                            {record.payments.length}
                          </span>
                        )}
                        <Icon name={expandedPaymentIds.has(record.id) ? "chevron-up" : "chevron-down"} size={13} />
                      </button>
                    ) : (
                      <span>Not paid yet</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {record.remainingAmount > 0 && (
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPay({
                            teacherId,
                            teacherName: row.teacherName,
                            employeeId: row.employeeId,
                            department: row.department,
                            photoSeed: row.photoSeed,
                            recordId: record.id,
                            periodYear: record.periodYear,
                            periodMonth: record.periodMonth,
                            amount: record.amount,
                            paidAmount: record.paidAmount,
                            remainingAmount: record.remainingAmount,
                            status: record.status,
                            totalOwed: row.totalOwed,
                          });
                        }}
                      >
                        <Icon name="wallet" size={13} />
                        Pay
                      </Button>
                    )}
                  </td>
                </tr>
                {/* Per-payment audit trail — every disbursement that made
                 * this month's Paid total: exact date, time, method, and
                 * which admin/staff account recorded it. */}
                {expandedPaymentIds.has(record.id) && record.payments.length > 0 && (
                  <tr className="border-b border-border bg-slate-50/60">
                    <td colSpan={7} className="px-6 py-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                        {record.month} — payment history ({record.payments.length})
                      </p>
                      <ul className="space-y-1.5">
                        {record.payments.map((payment) => (
                          <li key={payment.id} className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs">
                            <span className="font-semibold text-navy-900">PKR {payment.amount.toLocaleString()}</span>
                            <span className="text-muted">{payment.paidAt}</span>
                            <span className="rounded-md border border-border bg-white px-1.5 py-0.5">{payment.method.replace("_", " ")}</span>
                            {payment.recordedBy ? <span className="text-muted">Received by {payment.recordedBy}</span> : null}
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </td>
    </tr>
  );
}

export function SalaryManagement() {
  const campusId = useActiveCampusFilter();
  const { data: rows = [], isLoading } = useSalaryOverview(campusId);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "PAID" | "PARTIALLY_PAID" | "PENDING">("all");
  const [payTarget, setPayTarget] = useState<SalaryOverviewRow | null>(null);
  const [payAllOpen, setPayAllOpen] = useState(false);
  const [setTarget, setSetTarget] = useState<SalaryOverviewRow | null>(null);
  const [expandedTeacherId, setExpandedTeacherId] = useState<string | null>(null);
  const { toast, showToast, dismiss } = useToast();

  const period = rows[0] ? `${MONTH_NAMES[rows[0].periodMonth - 1]} ${rows[0].periodYear}` : "";

  const statusApiValue: Record<string, SalaryOverviewRow["status"]> = { PAID: "Paid", PARTIALLY_PAID: "Partially Paid", PENDING: "Pending" };

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusApiValue[statusFilter]) return false;
      if (search && !r.teacherName.toLowerCase().includes(search.toLowerCase()) && !r.employeeId.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, search, statusFilter]);

  const totalPayroll = rows.reduce((sum, r) => sum + r.amount, 0);
  const paidCount = rows.filter((r) => r.status === "Paid").length;
  const pendingTotal = rows.reduce((sum, r) => sum + r.remainingAmount, 0);

  return (
    <div>
      <div className="grid gap-5 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-muted">Total Monthly Payroll{period && `, ${period}`}</p>
          <p className="mt-2 text-2xl font-bold text-navy-900">PKR {totalPayroll.toLocaleString()}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted">Fully Disbursed This Month</p>
          <p className="mt-2 text-2xl font-bold text-good">
            {paidCount} / {rows.length}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted">Pending Disbursement</p>
          <p className="mt-2 text-2xl font-bold text-critical">PKR {pendingTotal.toLocaleString()}</p>
        </Card>
      </div>

      <Card className="mt-5">
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row">
            <Input icon="search" placeholder="Search by name or employee ID..." value={search} onChange={(e) => setSearch(e.target.value)} className="sm:max-w-xs" />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="sm:max-w-[180px]">
              <option value="all">All Status</option>
              <option value="PAID">Paid</option>
              <option value="PARTIALLY_PAID">Partially Paid</option>
              <option value="PENDING">Pending</option>
            </Select>
          </div>
          {/* Bulk payroll: one click pays every pending/partial current-month
           * salary; the modal previews count + total before confirming. */}
          <Button onClick={() => setPayAllOpen(true)} disabled={pendingTotal <= 0}>
            <Icon name="wallet" size={15} />
            Pay All Salaries
          </Button>
        </div>

        {isLoading ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading salary records...</p>
        ) : filtered.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">No teachers match the current filters.</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th></Th>
                <Th>Teacher</Th>
                <Th>Department</Th>
                <Th>Salary / Remaining</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </THead>
            <tbody>
              {filtered.map((row) => (
                <Fragment key={row.teacherId}>
                  <Tr
                    onClick={() => setExpandedTeacherId(expandedTeacherId === row.teacherId ? null : row.teacherId)}
                    className="cursor-pointer"
                  >
                    <Td className="w-8">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedTeacherId(expandedTeacherId === row.teacherId ? null : row.teacherId);
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                        aria-label={`${expandedTeacherId === row.teacherId ? "Collapse" : "Expand"} ${row.teacherName}'s salary history`}
                      >
                        <Icon name={expandedTeacherId === row.teacherId ? "chevron-up" : "chevron-down"} size={16} />
                      </button>
                    </Td>
                    <Td>
                      <Link
                        href={`/super-admin/teachers/${row.teacherId}?tab=salary`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-3 hover:text-brand-600"
                      >
                        <Avatar seed={row.photoSeed} size={30} />
                        <span>
                          <span className="block font-semibold">{row.teacherName}</span>
                          <span className="block text-xs text-muted">{row.employeeId}</span>
                        </span>
                      </Link>
                    </Td>
                    <Td className="text-muted">{row.department}</Td>
                    <Td>
                      <span className="font-semibold">PKR {row.amount.toLocaleString()}</span>
                      {row.remainingAmount > 0 && (
                        <span className="block text-xs text-critical">PKR {row.remainingAmount.toLocaleString()} remaining</span>
                      )}
                    </Td>
                    <Td>
                      <Badge tone={feeStatusTone(row.status)}>{row.status}</Badge>
                    </Td>
                    <Td className="text-right">
                      <span className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); setSetTarget(row); }}>
                          <Icon name="pencil" size={13} />
                          Set Salary
                        </Button>
                        {row.remainingAmount > 0 && (
                          <Button size="sm" onClick={(e) => { e.stopPropagation(); setPayTarget(row); }}>
                            <Icon name="wallet" size={13} />
                            Pay Salary
                          </Button>
                        )}
                      </span>
                    </Td>
                  </Tr>
                  {expandedTeacherId === row.teacherId && <TeacherSalaryHistoryRows teacherId={row.teacherId} row={row} onPay={setPayTarget} />}
                </Fragment>
              ))}
            </tbody>
          </Table>
        )}
        <p className="border-t border-border px-6 py-4 text-sm text-muted">
          Showing {filtered.length} of {rows.length} teachers
        </p>
      </Card>

      <PaySalaryModal
        row={payTarget}
        onClose={() => setPayTarget(null)}
        onPaid={() =>
          payTarget &&
          showToast(
            payTarget.remainingAmount > 0 ? "Payment recorded" : "Salary paid",
            `A payment for ${payTarget.teacherName} has been recorded.`,
          )
        }
      />
      <PayAllSalariesModal
        open={payAllOpen}
        rows={rows}
        onClose={() => setPayAllOpen(false)}
        onPaid={() => showToast("Bulk payment complete", "All pending salaries have been paid.")}
      />
      <SetSalaryModal
        row={setTarget}
        onClose={() => setSetTarget(null)}
        onSaved={() => setTarget && showToast("Salary updated", `${setTarget.teacherName}'s monthly salary has been saved.`)}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
