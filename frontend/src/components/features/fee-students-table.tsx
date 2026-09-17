"use client";

import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td, Pagination } from "@/components/ui/table";
import { PillTabs } from "@/components/ui/pill-tabs";
import { CollectFeeModal } from "./collect-fee-modal";
import { useToast, Toast } from "@/components/ui/toast";
import { useStudents } from "@/lib/api/students";
import { useClassSections } from "@/lib/api/classSections";
import { useStudentFeeHistory } from "@/lib/api/fees";
import { useActiveCampusFilter } from "@/lib/session";
import type { Student } from "@/lib/types";

const PAGE_SIZE = 8;

/**
 * A single student's month-by-month unpaid ledger, mounted only while
 * their row is expanded — mirroring the salary page's expandable
 * teacher-history pattern. Each unpaid month gets its own Collect
 * button (backend applies payments oldest-invoice-first, so collecting
 * the current month first is always safe); paid months render their
 * settled date for a compact "full history" at a glance.
 */
function StudentFeeMonthsRows({ student, onCollect }: { student: Student; onCollect: (student: Student) => void }) {
  const { data: history = [], isLoading } = useStudentFeeHistory(student.id);

  if (isLoading) {
    return (
      <tr>
        <td colSpan={5} className="px-6 py-6 text-center text-sm text-muted">
          Loading fee months...
        </td>
      </tr>
    );
  }

  if (history.length === 0) {
    return (
      <tr>
        <td colSpan={5} className="px-6 py-6 text-center text-sm text-muted">
          No fee months on record yet.
        </td>
      </tr>
    );
  }

  return (
    <tr>
      {/* The expanded ledger must span the table's full width: rendering a
       * div directly inside <tbody> breaks out of table layout (HTML
       * parsers hoist it above the table), so the container lives inside a
       * colSpan-5 <td> and the inner table stretches with w-full. */}
      <td colSpan={5} className="bg-slate-50 px-6 py-4">
        <div className="w-full overflow-hidden rounded-lg border border-border bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                <th className="px-4 py-2">Month</th>
                <th className="px-4 py-2">Amount</th>
                <th className="px-4 py-2">Paid</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {history.map((record) => {
                const remaining = record.amount - record.paidAmount;
                return (
                  <tr key={record.month} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5 font-medium text-navy-900">{record.month}</td>
                    <td className="px-4 py-2.5">PKR {record.amount.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-good">{record.paidAmount > 0 ? `PKR ${record.paidAmount.toLocaleString()}` : "—"}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={feeStatusTone(record.status)}>{record.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {remaining > 0 ? (
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCollect(student);
                          }}
                        >
                          <Icon name="wallet" size={13} />
                          Collect
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-good">
                          <Icon name="check-circle" size={13} />
                          {record.paidOn ?? "Settled"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">Payments apply to the oldest unpaid month first — collect any month to clear dues in order.</p>
      </td>
    </tr>
  );
}

export function FeeStudentsTable() {
  const campusId = useActiveCampusFilter();
  const { data: students = [], isLoading } = useStudents({ campusId });
  const { data: classSections = [] } = useClassSections({ campusId });
  const [statusFilter, setStatusFilter] = useState("All");
  const [classFilter, setClassFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [collectTarget, setCollectTarget] = useState<Student | null>(null);
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const { toast, showToast, dismiss } = useToast();

  const filtered = useMemo(() => {
    return students.filter((s) => {
      if (statusFilter !== "All" && s.feeStatus !== statusFilter) return false;
      if (classFilter !== "all" && s.classId !== classFilter) return false;
      if (search && !s.name.toLowerCase().includes(search.toLowerCase()) && !s.rollNo.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [students, statusFilter, classFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row">
        <Input
          icon="search"
          placeholder="Search by name or ID..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="sm:max-w-xs"
        />
        <Select
          value={classFilter}
          onChange={(e) => {
            setClassFilter(e.target.value);
            setPage(1);
          }}
          className="sm:max-w-[200px]"
        >
          <option value="all">All Classes</option>
          {classSections.map((section) => (
            <option key={section.id} value={section.id}>
              {section.grade}, Section {section.section}
            </option>
          ))}
        </Select>
      </div>

      <div className="border-b border-border p-4">
        <PillTabs
          options={[
            { label: "All", value: "All" },
            { label: "Paid", value: "Paid" },
            { label: "Pending", value: "Pending" },
            { label: "Overdue", value: "Overdue" },
          ]}
          value={statusFilter}
          onChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        />
      </div>

      {isLoading && <p className="px-6 py-14 text-center text-sm text-muted">Loading students...</p>}

      {!isLoading && (
        <Table>
          <THead>
            <tr>
              <Th className="w-8"></Th>
              <Th>Roll No</Th>
              <Th>Student Name</Th>
              <Th>Class</Th>
              <Th>Status</Th>
              <Th className="text-right">Action</Th>
            </tr>
          </THead>
          <tbody>
            {paged.map((student) => (
              <Fragment key={student.id}>
                <Tr
                  onClick={() => setExpandedStudentId(expandedStudentId === student.id ? null : student.id)}
                  className="cursor-pointer"
                >
                  <Td className="w-8">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedStudentId(expandedStudentId === student.id ? null : student.id);
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                      aria-label={`${expandedStudentId === student.id ? "Collapse" : "Expand"} ${student.name}'s fee months`}
                    >
                      <Icon name={expandedStudentId === student.id ? "chevron-up" : "chevron-down"} size={16} />
                    </button>
                  </Td>
                  <Td className="font-medium">{student.rollNo}</Td>
                  <Td>
                    <Link href={`/super-admin/students/${student.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-3 hover:text-brand-600">
                      <Avatar seed={student.photoSeed} size={30} />
                      <span className="font-semibold">{student.name}</span>
                    </Link>
                  </Td>
                  <Td className="text-muted">{student.className}</Td>
                  <Td>
                    <Badge tone={feeStatusTone(student.feeStatus)}>{student.feeStatus}</Badge>
                  </Td>
                  <Td className="text-right">
                    {student.feeStatus === "Paid" ? (
                      // Already settled for the current month — the button
                      // reappears on its own once a new month's invoice is
                      // generated and feeStatus flips back to Pending, so
                      // there's nothing to click until then.
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-good">
                        <Icon name="check-circle" size={15} />
                        Paid this month
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCollectTarget(student);
                        }}
                      >
                        Collect Fee
                      </Button>
                    )}
                  </Td>
                </Tr>
                {expandedStudentId === student.id && (
                  <StudentFeeMonthsRows
                    student={student}
                    onCollect={(target) => setCollectTarget(target)}
                  />
                )}
              </Fragment>
            ))}
          </tbody>
        </Table>
      )}

      <div className="flex flex-col gap-3 border-t border-border p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">
          Showing {paged.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1} to {(page - 1) * PAGE_SIZE + paged.length} of {filtered.length} students
        </p>
        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
      </div>

      <CollectFeeModal
        student={collectTarget}
        onClose={() => setCollectTarget(null)}
        onCollected={() => showToast("Payment recorded", `Fee collected successfully for ${collectTarget?.name}.`)}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </Card>
  );
}
