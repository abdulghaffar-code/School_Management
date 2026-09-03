"use client";

import { useMemo, useState } from "react";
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
import { useActiveCampusFilter } from "@/lib/session";
import type { Student } from "@/lib/types";

const PAGE_SIZE = 8;

export function FeeStudentsTable() {
  const campusId = useActiveCampusFilter();
  const { data: students = [], isLoading } = useStudents({ campusId });
  const { data: classSections = [] } = useClassSections({ campusId });
  const [statusFilter, setStatusFilter] = useState("All");
  const [classFilter, setClassFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [collectTarget, setCollectTarget] = useState<Student | null>(null);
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
              <Th>Roll No</Th>
              <Th>Student Name</Th>
              <Th>Class</Th>
              <Th>Status</Th>
              <Th className="text-right">Action</Th>
            </tr>
          </THead>
          <tbody>
            {paged.map((student) => (
              <Tr key={student.id}>
                <Td className="font-medium">{student.rollNo}</Td>
                <Td>
                  <Link href={`/super-admin/students/${student.id}`} className="flex items-center gap-3 hover:text-brand-600">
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
                    <Button size="sm" variant="primary" onClick={() => setCollectTarget(student)}>
                      Collect Fee
                    </Button>
                  )}
                </Td>
              </Tr>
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
