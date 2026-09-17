"use client";

import { use, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Icon, type IconName } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { ProfileHeader, ProfileTabs } from "@/components/features/profile-header";
import { ProfileAttendancePanel } from "@/components/features/profile-attendance-panel";
import { TimetablePanel } from "@/components/features/timetable-panel";
import { ContactPersonModal } from "@/components/features/contact-person-modal";
import { CollectFeeModal } from "@/components/features/collect-fee-modal";
import { StudentEditModal } from "@/components/features/student-edit-modal";
import { StudentFeeSetupModal } from "@/components/features/student-fee-setup-modal";
import { TransferStudentCampusModal } from "@/components/features/transfer-student-campus-modal";
import { useToast, Toast } from "@/components/ui/toast";
import { useStudent, useSetFeeOverride } from "@/lib/api/students";
import { useStudentTransactions } from "@/lib/api/fees";
import { useClassSection } from "@/lib/api/classSections";
import { useGrades } from "@/lib/api/grades";
import { useStudentFeeHistory } from "@/lib/api/fees";
import { useClassTimetable } from "@/lib/api/timetable";
import { useCampuses } from "@/lib/api/campuses";
import { ApiError } from "@/lib/api-client";
import { useSession } from "@/lib/session";
import { SUBJECT_ICON_TINTS } from "@/lib/subject-icons";
import { formatDisplayDate } from "@/lib/format";

const tabs = [
  { label: "Attendance", value: "attendance" },
  { label: "Fee", value: "fee" },
  { label: "Subjects", value: "subjects" },
  { label: "Teachers", value: "teachers" },
];

export default function StudentProfilePage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = use(params);
  const { data: student, isLoading } = useStudent(studentId);
  const { data: section } = useClassSection(student?.classId ?? null);
  // Grades are campus-scoped — the student's own campus's grade
  // configurations (subjects/fee defaults) are the relevant ones here.
  const { data: grades = [] } = useGrades(student?.campusId);
  const { data: feeHistory = [] } = useStudentFeeHistory(studentId);
  const { data: transactions = [] } = useStudentTransactions(studentId);
  const { data: classTimetable = [] } = useClassTimetable(student?.classId ?? "");
  const { data: campuses = [] } = useCampuses();
  const setFeeOverride = useSetFeeOverride();
  const [tab, setTab] = useState("attendance");
  const [contactOpen, setContactOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [feeSetupOpen, setFeeSetupOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [collectOpen, setCollectOpen] = useState(false);
  const { toast, showToast, dismiss } = useToast();
  const { user } = useSession();

  if (isLoading) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading student profile...</p>;
  }

  if (!student) {
    return (
      <div>
        <PageHeader title="Student not found" description="This student record does not exist." />
        <EmptyState
          icon="users"
          title="No matching student"
          action={
            <Link href="/super-admin/students">
              <Button>Back to Students Directory</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const gradeConfig = section ? grades.find((g) => g.grade === section.grade) : undefined;
  const isCustomFee = !!student.customFeeStructure?.length;
  const effectiveFeeStructure = isCustomFee ? student.customFeeStructure! : gradeConfig?.feeStructure ?? [];
  const totalFee = effectiveFeeStructure.reduce((sum, fee) => sum + fee.amount, 0);
  const campusName = campuses.find((c) => c.id === student.campusId)?.name ?? "—";

  return (
    <div>
      <PageHeader
        breadcrumb={
          <span className="flex items-center gap-1.5">
            <Link href="/super-admin/students" className="hover:text-brand-600">
              Students
            </Link>
            <Icon name="chevron-right" size={13} />
            <span className="font-semibold text-navy-900">{student.className}</span>
          </span>
        }
        title={student.name}
        description="Student profile, attendance, and fee history."
        showBack
      />

      <ProfileHeader
        photoSeed={student.photoSeed}
        name={student.name}
        idLabel={`#${student.displayId} · ${student.className}`}
        contactLabel="Contact Guardian"
        onContactClick={() => setContactOpen(true)}
        onEditClick={() => setEditOpen(true)}
        extraAction={
          user?.isCrossCampus ? { label: "Transfer Campus", icon: "building", onClick: () => setTransferOpen(true) } : undefined
        }
        metaFields={[
          { label: "Date of Birth", value: formatDisplayDate(student.dob) },
          { label: "Enrollment Date", value: formatDisplayDate(student.enrollmentDate) },
          { label: "Gender", value: student.gender },
          { label: "Roll Number", value: student.rollNo },
          { label: "Status", value: student.status },
          { label: "Campus", value: campusName },
          { label: "Guardian", value: student.guardianName },
          { label: "Guardian Contact", value: student.contact },
          { label: "Guardian Email", value: student.email || "—" },
          { label: "Student Contact", value: student.studentContact || "—" },
          { label: "Student Email", value: student.studentEmail || "—" },
        ]}
      />

      <ProfileTabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === "attendance" && <ProfileAttendancePanel entityId={student.id} entityType="student" showActivityLog />}

      {tab === "fee" && (
        <div className="mt-5 rounded-xl border border-border bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {isCustomFee
                ? `Fee structure has been manually configured for ${student.name}.`
                : `Fee structure for ${student.className}, as configured under Settings, Subject and Fee.`}
            </p>
            <div className="flex items-center gap-3">
              <Badge tone={feeStatusTone(student.feeStatus)} dot>
                {student.feeStatus}
              </Badge>
              <Button variant="outline" size="sm" onClick={() => setFeeSetupOpen(true)}>
                <Icon name="settings" size={14} />
                Manual Fee Setup
              </Button>
            </div>
          </div>
          {effectiveFeeStructure.length > 0 ? (
            <Table className="mt-4">
              <THead>
                <tr>
                  <Th>Fee Head</Th>
                  <Th className="text-right">Amount</Th>
                </tr>
              </THead>
              <tbody>
                {effectiveFeeStructure.map((fee) => (
                  <Tr key={fee.id}>
                    <Td>{fee.label}</Td>
                    <Td className="text-right">PKR {fee.amount.toLocaleString()}</Td>
                  </Tr>
                ))}
                <Tr className="bg-slate-50">
                  <Td className="font-bold">Total</Td>
                  <Td className="text-right font-bold">PKR {totalFee.toLocaleString()}</Td>
                </Tr>
              </tbody>
            </Table>
          ) : (
            <p className="mt-4 text-sm text-muted">
              No fee heads apply to {student.name} yet. Use Manual Fee Setup to configure this student&rsquo;s fees.
            </p>
          )}
        </div>
      )}      {tab === "fee" && (
        <div className="mt-5 rounded-xl border border-border bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-navy-900">Monthly Fee Ledger</p>
              <p className="mt-1 text-sm text-muted">
                Complete month-by-month payment history for {student.name}, since enrollment.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCollectOpen(true)}
              disabled={student.feeStatus === "Paid"}
            >
              <Icon name="wallet" size={14} />
              Collect
            </Button>
        </div>
          <Table className="mt-4">
            <THead>
              <tr>
                <Th>Month</Th>
                <Th>Amount</Th>
                <Th>Paid</Th>
                <Th>Status</Th>
                <Th>Paid On</Th>
                <Th>Method</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </THead>
            <tbody>
              {feeHistory.map((record) => {
                const remaining = record.amount - record.paidAmount;
                return (
                  <Tr key={record.month}>
                    <Td className="font-medium">{record.month}</Td>
                    <Td>PKR {record.amount.toLocaleString()}</Td>
                    <Td className="text-good">{record.paidAmount > 0 ? `PKR ${record.paidAmount.toLocaleString()}` : "—"}</Td>
                    <Td>
                      <Badge tone={feeStatusTone(record.status)} dot>
                        {record.status}
                      </Badge>
                    </Td>
                    <Td className="text-muted">{record.paidOn ?? "Not paid yet"}</Td>
                    <Td className="text-muted">{record.method?.replace("_", " ") ?? "-"}</Td>
                    <Td className="text-right">
                      {remaining > 0 ? (
                        <Button size="sm" onClick={() => setCollectOpen(true)}>
                          <Icon name="wallet" size={13} />
                          Collect
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-good">
                          <Icon name="check-circle" size={13} />
                          Settled
                        </span>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </div>
      )}
      {tab === "fee" && (
        <div className="mt-5 rounded-xl border border-border bg-white p-6">
          <p className="text-sm font-bold text-navy-900">Payment History</p>
          <p className="mt-1 text-sm text-muted">Every recorded payment transaction, newest first.</p>
          {transactions.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No payments have been recorded yet.</p>
          ) : (
            <Table className="mt-4">
              <THead>
                <tr>
                  <Th>Receipt</Th>
                  <Th>Amount</Th>
                  <Th>Date</Th>
                  <Th>Method</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Applied To</Th>
                </tr>
              </THead>
              <tbody>
                {transactions.map((txn) => (
                  <Tr key={txn.id}>
                    <Td className="font-medium">{txn.displayId}</Td>
                    <Td>PKR {txn.amount.toLocaleString()}</Td>
                    <Td className="text-muted">{formatDisplayDate(txn.date)}</Td>
                    <Td className="text-muted">{txn.method.replace("_", " ")}</Td>
                    <Td>
                      <Badge tone={feeStatusTone(txn.status === "Success" ? "Paid" : "Pending")}>{txn.status}</Badge>
                    </Td>
                    <Td className="text-right text-muted">
                      {txn.items.map((item) => item.label).join(", ") || "—"}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
      )}
      {tab === "subjects" && (
        <div className="mt-5 rounded-xl border border-border bg-white p-6">
          <p className="text-sm text-muted">
            Enrolled subjects for {student.className}, as configured under Settings, Subject and Fee.
          </p>
          {gradeConfig && gradeConfig.subjects.length > 0 ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {gradeConfig.subjects.map((subject) => (
                <div key={subject.id} className="flex items-center gap-3 rounded-lg border border-border px-4 py-3">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                      SUBJECT_ICON_TINTS[subject.icon] ?? "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Icon name={subject.icon as IconName} size={16} />
                  </span>
                  <span className="font-semibold text-navy-900">{subject.name}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">
              No subjects have been configured for {student.className} yet. Add them under Settings, Subject and Fee.
            </p>
          )}
        </div>
      )}
      {tab === "teachers" && (
        <div className="mt-5 rounded-xl border border-border bg-white p-6">
          <p className="text-sm text-muted">
            Teachers and periods for {student.className}, from the class weekly timetable.
          </p>
          <TimetablePanel
            slots={classTimetable}
            showTeacher
            emptyMessage={`No timetable has been set up for ${student.className} yet.`}
          />
        </div>
      )}

      <ContactPersonModal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        recipientName={student.guardianName}
        recipientRole="Guardian"
        recipientUserId={(student as { guardianUserId?: string }).guardianUserId}
        onSent={() => showToast("Message sent", `Your message has been delivered to ${student.guardianName}.`)}
      />
      <StudentEditModal
        student={editOpen ? student : null}
        onClose={() => setEditOpen(false)}
        onSave={(updated) => {
          showToast("Profile updated", `${updated.name}'s profile has been saved.`);
        }}
      />
      <StudentFeeSetupModal
        open={feeSetupOpen}
        student={student}
        gradeDefaultFeeStructure={gradeConfig?.feeStructure ?? []}
        onClose={() => setFeeSetupOpen(false)}
        onSave={async (feeStructure) => {
          try {
            await setFeeOverride.mutateAsync({ id: student.id, feeHeads: feeStructure.map((f) => ({ label: f.label, amount: f.amount })) });
            showToast("Fee setup saved", `${student.name}'s fee structure has been updated.`);
          } catch (err) {
            showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
          }
        }}
      />
      <TransferStudentCampusModal
        open={transferOpen}
        student={transferOpen ? student : null}
        onClose={() => setTransferOpen(false)}
        onTransferred={(campusName) => showToast("Student transferred", `${student.name} has been moved to ${campusName}.`)}
      />
      <CollectFeeModal
        student={collectOpen ? student : null}
        onClose={() => setCollectOpen(false)}
        onCollected={() => showToast("Payment recorded", `Fee collected successfully for ${student.name}.`)}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
