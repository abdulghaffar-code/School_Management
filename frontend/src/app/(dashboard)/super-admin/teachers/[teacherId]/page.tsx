"use client";

import { Fragment, Suspense, use, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { StatCard } from "@/components/ui/stat-card";
import { ProfileHeader, ProfileTabs } from "@/components/features/profile-header";
import { ProfileAttendancePanel } from "@/components/features/profile-attendance-panel";
import { TimetablePanel } from "@/components/features/timetable-panel";
import { ContactPersonModal } from "@/components/features/contact-person-modal";
import { TeacherEditModal } from "@/components/features/teacher-edit-modal";
import { TransferTeacherCampusModal } from "@/components/features/transfer-teacher-campus-modal";
import { useToast, Toast } from "@/components/ui/toast";
import { useTeacher } from "@/lib/api/teachers";
import { useFullTeacherSalaryHistory, useTeacherSalaryAmountHistory, type SalaryOverviewRow } from "@/lib/api/salaries";
import { PaySalaryModal } from "@/components/features/pay-salary-modal";
import { useTeacherTimetable, useWorkingDays } from "@/lib/api/timetable";
import { useSubjects, iconForSubject } from "@/lib/api/subjects";
import { useRoles } from "@/lib/api/roles";
import { useCampuses } from "@/lib/api/campuses";
import { useSession } from "@/lib/session";
import { SUBJECT_ICON_TINTS } from "@/lib/subject-icons";
import { formatDisplayDate } from "@/lib/format";
import type { WeeklyTimetableSlot } from "@/lib/types";

const tabs = [
  { label: "Attendance", value: "attendance" },
  { label: "Salary", value: "salary" },
  { label: "Periods", value: "periods" },
  { label: "Subjects", value: "subjects" },
];

function durationMinutes(start: string, end: string) {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return eh * 60 + em - (sh * 60 + sm);
}

function TeacherProfileContent({ teacherId }: { teacherId: string }) {
  const searchParams = useSearchParams();
  const { data: teacher, isLoading } = useTeacher(teacherId);
  const { data: fullSalaryHistory = [] } = useFullTeacherSalaryHistory(teacherId);
  const { data: salaryAmountHistory = [] } = useTeacherSalaryAmountHistory(teacherId);
  const { data: teacherTimetable = [] } = useTeacherTimetable(teacherId);
  const { data: subjects = [] } = useSubjects();
  const { data: workingDays = [] } = useWorkingDays();
  const { data: roles = [] } = useRoles();
  const { data: campuses = [] } = useCampuses();
  const initialTab = searchParams.get("tab");
  const [tab, setTab] = useState(tabs.some((t) => t.value === initialTab) ? initialTab! : "attendance");
  const [contactOpen, setContactOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<SalaryOverviewRow | null>(null);
  const [expandedYears, setExpandedYears] = useState<Set<number>>(new Set());
  const [expandedPaymentIds, setExpandedPaymentIds] = useState<Set<string>>(new Set());
  const { toast, showToast, dismiss } = useToast();
  const { user } = useSession();

  const toggleYear = (year: number) => {
    setExpandedYears((prev) => {
      const next = new Set(prev);
      if (next.has(year)) next.delete(year);
      else next.add(year);
      return next;
    });
  };

  // Which month rows' per-payment history is expanded. Keyed by the
  // salary record id — not the month label — so two rows never collide
  // across year groups.
  const togglePaymentHistory = (recordId: string) => {
    setExpandedPaymentIds((prev) => {
      const next = new Set(prev);
      if (next.has(recordId)) next.delete(recordId);
      else next.add(recordId);
      return next;
    });
  };

  if (isLoading) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading teacher profile...</p>;
  }

  if (!teacher) {
    return (
      <div>
        <PageHeader title="Teacher not found" description="This teacher record does not exist." />
        <EmptyState
          icon="user-check"
          title="No matching teacher"
          action={
            <Link href="/super-admin/teachers">
              <Button>Back to Teachers Directory</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const subjectGroups = teacherTimetable.reduce<Record<string, WeeklyTimetableSlot[]>>((acc, slot) => {
    if (!acc[slot.subject]) acc[slot.subject] = [];
    acc[slot.subject].push(slot);
    return acc;
  }, {});

  const totalOwed = fullSalaryHistory.reduce(
    (sum, yearGroup) => sum + yearGroup.months.reduce((yearSum, record) => yearSum + record.remainingAmount, 0),
    0,
  );

  return (
    <div>
      <PageHeader
        breadcrumb={
          <span className="flex items-center gap-1.5">
            <Link href="/super-admin/teachers" className="hover:text-brand-600">
              Teachers
            </Link>
            <Icon name="chevron-right" size={13} />
            <span className="font-semibold text-navy-900">{teacher.department}</span>
          </span>
        }
        title={teacher.name}
        description="Teacher profile, attendance, and salary history."
        showBack
      />

      <ProfileHeader
        photoSeed={teacher.photoSeed}
        name={teacher.name}
        idLabel={`#${teacher.employeeId}`}
        contactLabel="Contact Teacher"
        onContactClick={() => setContactOpen(true)}
        onEditClick={() => setEditOpen(true)}
        extraAction={
          user?.isCrossCampus ? { label: "Transfer Campus", icon: "building", onClick: () => setTransferOpen(true) } : undefined
        }
        metaFields={[
          { label: "Joining Date", value: formatDisplayDate(teacher.joiningDate) },
          { label: "Department", value: teacher.department },
          { label: "Primary Contact", value: teacher.contact },
          { label: "Status", value: teacher.status },
          { label: "Gender", value: teacher.gender ?? "Not specified" },
          { label: "Email", value: teacher.email || "Not specified" },
          {
            label: "Assigned Role",
            value: roles.find((r) => r.id === teacher.roleId)?.name ?? (teacher.roleId ? "Loading…" : "No portal access"),
          },
          {
            label: "Campus",
            value: campuses.find((c) => c.id === teacher.campusId)?.name ?? (teacher.campusId ? "Loading…" : "Not assigned"),
          },
        ]}
      />

      <ProfileTabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === "attendance" && <ProfileAttendancePanel entityId={teacher.id} entityType="teacher" showActivityLog={false} />}

      {tab === "salary" && (
        <div className="mt-5 space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <StatCard label="Current Monthly Salary" value={`PKR ${Number(teacher.salaryAmount ?? 0).toLocaleString()}`} icon="wallet" iconTone="info" />
            <StatCard
              label="Total Amount Owed"
              value={`PKR ${totalOwed.toLocaleString()}`}
              icon="alert-triangle"
              iconTone={totalOwed > 0 ? "critical" : "good"}
              helper={totalOwed > 0 ? "Summed across every unpaid or partially-paid month." : "Fully settled — nothing pending."}
            />
          </div>

          <div className="rounded-xl border border-border bg-white p-6">
            <p className="text-sm font-bold text-navy-900">Salary Rate History</p>
            <p className="mt-1 text-sm text-muted">When {teacher.name}&rsquo;s standard monthly salary amount itself was changed.</p>
            {salaryAmountHistory.length === 0 ? (
              <p className="mt-4 text-sm text-muted">No salary changes recorded yet — the current amount has been in effect since joining.</p>
            ) : (
              <div className="mt-4 divide-y divide-border">
                {salaryAmountHistory.map((change, index) => (
                  <div key={index} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <span className="text-muted">{formatDisplayDate(change.changedAt)}</span>
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="text-muted line-through">PKR {change.oldAmount.toLocaleString()}</span>
                      <Icon name="arrow-right" size={14} className="text-slate-400" />
                      <span className="text-navy-900">PKR {change.newAmount.toLocaleString()}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-white p-6">
            <p className="text-sm font-bold text-navy-900">Monthly Payroll Ledger</p>
            <p className="mt-1 text-sm text-muted">Complete month by month salary disbursement record for {teacher.name}.</p>
            <div className="mt-4 space-y-3">
              {fullSalaryHistory.map((yearGroup, index) => {
                const isOpen = expandedYears.has(yearGroup.year) || (expandedYears.size === 0 && index === 0);
                const yearOwed = yearGroup.months.reduce((sum, record) => sum + record.remainingAmount, 0);
                return (
                  <div key={yearGroup.year} className="overflow-hidden rounded-lg border border-border">
                    <button
                      type="button"
                      onClick={() => toggleYear(yearGroup.year)}
                      className="flex w-full items-center justify-between gap-3 bg-slate-50 px-4 py-3 text-left hover:bg-slate-100"
                    >
                      <span className="flex items-center gap-3">
                        <span className="text-sm font-bold text-navy-900">{yearGroup.year}</span>
                        <span className="text-xs text-muted">{yearGroup.months.length} months</span>
                      </span>
                      <span className="flex items-center gap-3">
                        {yearOwed > 0 && <span className="text-xs font-semibold text-critical">PKR {yearOwed.toLocaleString()} owed</span>}
                        <Icon name={isOpen ? "chevron-up" : "chevron-down"} size={16} className="text-slate-400" />
                      </span>
                    </button>
                    {isOpen && (
                      <Table>
                        <THead>
                          <tr>
                            <Th>Month</Th>
                            <Th>Amount</Th>
                            <Th>Paid</Th>
                            <Th>Remaining</Th>
                            <Th>Status</Th>
                            <Th>Last Paid On</Th>
                            <Th className="text-right">Actions</Th>
                          </tr>
                        </THead>
                        <tbody>
                          {yearGroup.months.map((record) => (
                            <Fragment key={record.id}>
                            <Tr>
                              <Td className="font-medium">{record.month}</Td>
                              <Td>PKR {record.amount.toLocaleString()}</Td>
                              <Td className="text-good">{record.paidAmount > 0 ? `PKR ${record.paidAmount.toLocaleString()}` : "—"}</Td>
                              <Td>
                                {record.remainingAmount > 0 ? (
                                  <span className="font-semibold text-critical">PKR {record.remainingAmount.toLocaleString()}</span>
                                ) : (
                                  "—"
                                )}
                              </Td>
                              <Td>
                                <Badge tone={feeStatusTone(record.status)} dot>
                                  {record.status}
                                </Badge>
                              </Td>
                              <Td className="text-muted">
                                {record.paidOn ? `${record.paidOn}${record.paidTime ? `, ${record.paidTime}` : ""}` : "Not paid yet"}
                              </Td>
                              <Td className="text-right">
                                <span className="inline-flex items-center justify-end gap-2">
                                  {/* Expandable per-payment history — a month
                                   * settled across several partial payments
                                   * shows every one of them: amount, method,
                                   * exact date/time, and who recorded it. */}
                                  {record.payments.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => togglePaymentHistory(record.id)}
                                      aria-label={`${expandedPaymentIds.has(record.id) ? "Hide" : "Show"} payment history for ${record.month}`}
                                      title="Payment history"
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                                    >
                                      <Icon name={expandedPaymentIds.has(record.id) ? "chevron-up" : "chevron-down"} size={15} />
                                    </button>
                                  )}
                                  {record.remainingAmount > 0 && (
                                    <Button
                                      size="sm"
                                      onClick={() =>
                                        setPayTarget({
                                          teacherId: teacher.id,
                                          teacherName: teacher.name,
                                          employeeId: teacher.employeeId,
                                          department: teacher.department,
                                          photoSeed: teacher.photoSeed,
                                          recordId: record.id,
                                          periodYear: record.periodYear,
                                          periodMonth: record.periodMonth,
                                          amount: record.amount,
                                          paidAmount: record.paidAmount,
                                          remainingAmount: record.remainingAmount,
                                          status: record.status,
                                          totalOwed,
                                        })
                                      }
                                    >
                                      <Icon name="wallet" size={13} />
                                      Pay
                                    </Button>
                                  )}
                                </span>
                              </Td>
                            </Tr>
                            {expandedPaymentIds.has(record.id) && record.payments.length > 0 && (
                              <tr>
                                <td colSpan={7} className="bg-slate-50 px-4 py-3">
                                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                                    {record.month} — payment history ({record.payments.length})
                                  </p>
                                  <div className="overflow-hidden rounded-lg border border-border bg-white">
                                    {record.payments.map((payment) => (
                                      <div key={payment.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 text-sm last:border-0">
                                        <span className="font-semibold text-navy-900">PKR {payment.amount.toLocaleString()}</span>
                                        <span className="text-muted">{payment.method.replace("_", " ")}</span>
                                        <span className="text-muted">{payment.paidAt}</span>
                                        <span className="text-muted">{payment.recordedBy ? `Received by ${payment.recordedBy}` : ""}</span>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                            </Fragment>
                          ))}
                        </tbody>
                      </Table>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === "periods" && (
        <div className="mt-5 rounded-xl border border-border bg-white p-6">
          <p className="text-sm text-muted">
            Weekly period schedule for {teacher.name}, showing the class and time for each period.
          </p>
          <TimetablePanel
            slots={teacherTimetable}
            showClass
            emptyMessage={`No periods have been assigned to ${teacher.name} yet.`}
          />
        </div>
      )}

      {tab === "subjects" && (
        <div className="mt-5 rounded-xl border border-border bg-white p-6">
          <p className="text-sm text-muted">
            Subjects assigned to {teacher.name}, with the day, time, and duration of each period.
          </p>
          {Object.keys(subjectGroups).length === 0 ? (
            <p className="mt-4 text-sm text-muted">No subjects have been assigned to {teacher.name} yet.</p>
          ) : (
            <div className="mt-4 space-y-4">
              {Object.entries(subjectGroups).map(([subject, occurrences]) => {
                const icon = iconForSubject(subjects, subject);
                return (
                  <div key={subject} className="rounded-lg border border-border">
                    <div className="flex items-center gap-3 border-b border-border bg-slate-50 px-4 py-3">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                          SUBJECT_ICON_TINTS[icon] ?? "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <Icon name={icon as IconName} size={15} />
                      </span>
                      <span className="font-bold text-navy-900">{subject}</span>
                      <Badge tone="neutral" className="ml-auto">
                        {occurrences.length} {occurrences.length === 1 ? "period" : "periods"} per week
                      </Badge>
                    </div>
                    <div className="divide-y divide-border">
                      {occurrences
                        .slice()
                        .sort((a, b) => {
                          return workingDays.indexOf(a.day) - workingDays.indexOf(b.day) || a.start.localeCompare(b.start);
                        })
                        .map((slot, index) => (
                          <div key={index} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                            <span className="font-semibold text-navy-900">{slot.day}</span>
                            <span className="flex items-center gap-1.5 text-muted">
                              <Icon name="clock" size={13} />
                              {slot.start} to {slot.end}
                            </span>
                            <span className="text-muted">{durationMinutes(slot.start, slot.end)} minutes</span>
                          </div>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ContactPersonModal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        recipientName={teacher.name}
        recipientRole="Teacher"
        recipientUserId={teacher.userId}
        onSent={() => showToast("Message sent", `Your message has been delivered to ${teacher.name}.`)}
      />
      <TeacherEditModal
        teacher={editOpen ? teacher : null}
        onClose={() => setEditOpen(false)}
        onSave={(updated) => {
          showToast("Profile updated", `${updated.name}'s profile has been saved.`);
        }}
      />
      <TransferTeacherCampusModal
        open={transferOpen}
        teacher={transferOpen ? teacher : null}
        onClose={() => setTransferOpen(false)}
        onTransferred={(campusName) => showToast("Teacher transferred", `${teacher.name} has been moved to ${campusName}.`)}
      />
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
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}

export default function TeacherProfilePage({ params }: { params: Promise<{ teacherId: string }> }) {
  const { teacherId } = use(params);
  return (
    <Suspense fallback={null}>
      <TeacherProfileContent teacherId={teacherId} />
    </Suspense>
  );
}
