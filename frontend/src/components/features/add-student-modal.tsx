"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { useForm, useWatch, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { DatePicker } from "@/components/ui/date-picker";
import { Icon } from "@/components/ui/icon";
import { CredentialsModal, type CredentialAccount } from "@/components/ui/credentials-modal";
import { useCampuses } from "@/lib/api/campuses";
import { classLabel } from "@/lib/class-label";
import { useClassSections } from "@/lib/api/classSections";
import { useGrades } from "@/lib/api/grades";
import { useCreateStudent, useSetFeeOverride } from "@/lib/api/students";
import { ApiError } from "@/lib/api-client";
import { useSession } from "@/lib/session";
import type { ClassSection, FeeHead, Student } from "@/lib/types";

interface EditableFeeHead extends FeeHead {
  key: string;
}

/** Local-time YYYY-MM-DD for today — the Joining Date field's default. */
function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function toEditableFeeHeads(list: FeeHead[]): EditableFeeHead[] {
  return list.map((fee, index) => ({ ...fee, key: `${fee.id}-${index}` }));
}

function normalizeFeeHeads(list: { label: string; amount: number }[]) {
  return JSON.stringify(list.map((f) => ({ label: f.label.trim(), amount: Number(f.amount) || 0 })));
}

const schema = z.object({
  name: z.string().min(1, "Full name is required"),
  dob: z.string().optional(),
  // Joining date — gates attendance-roster visibility (never shown for a
  // date before they joined). Required by the form; defaults to today.
  enrollmentDate: z.string().min(1, "Joining date is required"),
  gender: z.enum(["MALE", "FEMALE"]),
  studentContact: z.string().optional(),
  studentEmail: z.string().optional(),
  guardianName: z.string().optional(),
  contact: z.string().optional(),
  email: z.string().optional(),
  campusId: z.string().min(1, "Please select a campus"),
  classId: z.string().min(1, "Please select a class"),
  // No longer selectable: the portal-account role is fixed server-side
  // (student account -> student role, guardian account -> parent role),
  // so a client-supplied roleId could never mint a higher-privilege login.
  roleId: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export function AddStudentModal({
  open,
  onClose,
  onEnrolled,
  section,
}: {
  open: boolean;
  onClose: () => void;
  onEnrolled: (student: Student) => void;
  section?: ClassSection;
}) {
  const { data: campuses = [] } = useCampuses();
  // Classes must come from the SELECTED campus in the form — otherwise a
  // mismatched campus/class pair could be submitted (now also rejected
  // server-side). The fetch itself is campus-scoped server-side (never
  // downloads another campus's classes); the client filter additionally
  // keeps the dropdown empty until a campus is picked.
  const [formCampusId, setFormCampusId] = useState<string>("");
  const { data: fetchedSections = [] } = useClassSections(formCampusId ? { campusId: formCampusId } : {});
  const classSections = formCampusId ? fetchedSections.filter((s) => s.campusId === formCampusId) : [];
  // Grades (and their subjects/fees) are campus-scoped — only the selected
  // campus's own grade configurations are fetched.
  const { data: grades = [] } = useGrades(formCampusId || undefined);
  const createStudent = useCreateStudent();
  const setFeeOverride = useSetFeeOverride();
  const { user } = useSession();
  const [credentialAccounts, setCredentialAccounts] = useState<CredentialAccount[]>([]);
  const [emailAttempted, setEmailAttempted] = useState(true);
  const [submitError, setSubmitError] = useState("");
  const [feeRows, setFeeRows] = useState<EditableFeeHead[]>([]);

  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { gender: "MALE", enrollmentDate: todayIso() },
  });

  const watchedClassId = useWatch({ control, name: "classId" });
  const effectiveClassId = section?.id ?? watchedClassId;
  // A class picked for one campus is meaningless for another — clear it
  // whenever the campus selection changes (but never fight the preset
  // section's fixed class above).
  useEffect(() => {
    if (!section) setValue("classId", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formCampusId]);
  const effectiveGradeId = section?.gradeId ?? classSections.find((s) => s.id === effectiveClassId)?.gradeId;
  const grade = grades.find((g) => g.id === effectiveGradeId);
  const gradeDefaultFeeStructure = grade?.feeStructure ?? [];

  useEffect(() => {
    if (section) {
      setValue("classId", section.id);
      // Enrolling into a specific class pins the campus to that class's
      // own campus — the pair must agree (validated server-side too).
      setValue("campusId", section.campusId);
      setFormCampusId(section.campusId);
    }
  }, [section, setValue]);

  // Pre-select the admin's currently active campus (see the Topbar campus
  // switcher) as a convenience default — still freely changeable, and does
  // not affect what a cross-campus role can actually see/create elsewhere.
  useEffect(() => {
    if (open && user?.campusId) {
      setValue("campusId", user.campusId);
      setFormCampusId(user.campusId);
    }
  }, [open, user, setValue]);

  // Seed the fee editor from the selected class's grade default whenever the
  // resolved grade changes — mirrors StudentFeeSetupModal's "start from
  // grade default, edit freely" pattern, just up front at enrollment time
  // instead of as a separate step afterwards. Depends on `grade` itself
  // (not just effectiveGradeId), since grade only exists once useGrades()
  // resolves — depending on the id alone would miss that first load, as the
  // id is already stable from `section`/`classId` before grades ever arrive.
  useEffect(() => {
    setFeeRows(toEditableFeeHeads(gradeDefaultFeeStructure));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grade]);

  const updateFeeRow = (key: string, patch: Partial<EditableFeeHead>) => {
    setFeeRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeFeeRow = (key: string) => {
    setFeeRows((prev) => prev.filter((row) => row.key !== key));
  };

  const addFeeRow = () => {
    const key = `custom-${Date.now().toString(36)}`;
    setFeeRows((prev) => [...prev, { id: key, key, label: "", amount: 0 }]);
  };

  const feeTotal = feeRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError("");
    try {
      const { student, credentials, emailAttempted: attempted } = await createStudent.mutateAsync({
        name: values.name,
        gender: values.gender,
        dob: values.dob || undefined,
        enrollmentDate: values.enrollmentDate || undefined,
        studentContact: values.studentContact?.trim() || undefined,
        studentEmail: values.studentEmail?.trim() || undefined,
        guardianName: values.guardianName?.trim() || undefined,
        guardianPhone: values.contact?.trim() || undefined,
        guardianEmail: values.email?.trim() || undefined,
        campusId: values.campusId,
        classSectionId: section?.id ?? values.classId,
        // No rollNo — backend auto-generates a class-unique one (see
        // nextRollNo in student.service.js). No roleId either — the
        // backend now fixes portal roles server-side (student/parent).
      });

      // Only write a fee override when the admin actually changed something
      // from the grade default — otherwise leave the student inheriting the
      // grade's fee structure live, same as before this fee editor existed.
      const cleanedFeeRows = feeRows.filter((row) => row.label.trim()).map(({ key, ...fee }) => ({ ...fee, label: fee.label.trim() }));
      if (normalizeFeeHeads(cleanedFeeRows) !== normalizeFeeHeads(gradeDefaultFeeStructure)) {
        await setFeeOverride.mutateAsync({ id: student.id, feeHeads: cleanedFeeRows.map((f) => ({ label: f.label, amount: f.amount })) });
      }

      onEnrolled(student);
      reset({ gender: "MALE", classId: section?.id ?? "", enrollmentDate: todayIso() });
      setFeeRows(toEditableFeeHeads(gradeDefaultFeeStructure));
      onClose();

      if (credentials.length > 0) {
        setEmailAttempted(attempted);
        setCredentialAccounts(credentials.map((c) => ({ ...c, roleName: c.roleName || "Student" })));
      }
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Unable to enroll the student. Please try again.");
    }
  });

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Enroll New Student"
        description="Enter student credentials and assign to class"
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={onSubmit} disabled={createStudent.isPending}>
              <Icon name="user-plus" size={15} />
              {createStudent.isPending ? "Saving..." : "Save and Enroll Student"}
            </Button>
          </>
        }
      >
        <form onSubmit={onSubmit} noValidate className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Personal Information</p>
            <div className="mt-3 grid gap-5 sm:grid-cols-2">
              <Field label="Full Name" required className="sm:col-span-2">
                <Input placeholder="e.g. Emily Chen" {...register("name")} />
                {errors.name && <p className="mt-1.5 text-sm text-critical">{errors.name.message}</p>}
              </Field>
              <Field label="Date of Birth">
                <Controller
                  name="dob"
                  control={control}
                  render={({ field }) => (
                    <DatePicker value={field.value} onChange={field.onChange} placeholder="Select date of birth" />
                  )}
                />
              </Field>
              <Field
                label="Joining Date"
                required
                hint="The student appears in attendance only from this date onward."
              >
                <Controller
                  name="enrollmentDate"
                  control={control}
                  render={({ field }) => (
                    <DatePicker value={field.value} onChange={field.onChange} placeholder="Select joining date" />
                  )}
                />
                {errors.enrollmentDate && <p className="mt-1.5 text-sm text-critical">{errors.enrollmentDate.message}</p>}
              </Field>
              <Field label="Gender">
                <Select {...register("gender")}>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                </Select>
              </Field>
              <Field label="Student Contact Number" hint="Optional, used for the student's own portal login.">
                <Input icon="phone" placeholder="+1 (555) 000 0000" {...register("studentContact")} />
              </Field>
              <Field label="Student Email Address" hint="Optional, a login email will be sent here.">
                <Input type="email" icon="mail" placeholder="student@example.com" {...register("studentEmail")} />
              </Field>
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Parent or Guardian Details</p>
            <div className="mt-3 grid gap-5 sm:grid-cols-2">
              <Field label="Father or Guardian Name" className="sm:col-span-2">
                <Input placeholder="e.g. Michael Chen" {...register("guardianName")} />
              </Field>
              <Field label="Phone Number">
                <Input placeholder="+1 (555) 000 0000" {...register("contact")} />
              </Field>
              <Field label="Email Address" hint="Optional, a login email will be sent here.">
                <Input type="email" placeholder="guardian@example.com" {...register("email")} />
              </Field>
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Academic Assignment</p>
            <div className="mt-3 grid gap-5 sm:grid-cols-2">
              <Field label="Campus" required>
                <Select defaultValue="" {...register("campusId")} onChange={(e) => setFormCampusId(e.target.value)}>
                  <option value="" disabled>
                    Select campus...
                  </option>
                  {campuses.map((campus) => (
                    <option key={campus.id} value={campus.id}>
                      {campus.name}
                    </option>
                  ))}
                </Select>
                {errors.campusId && <p className="mt-1.5 text-sm text-critical">{errors.campusId.message}</p>}
              </Field>
              <Field label="Class or Grade" required>
                {section ? (
                  <Input disabled value={classLabel(section.grade, section.section)} icon="lock" />
                ) : (
                  <>
                    <Select defaultValue="" {...register("classId")}>
                      <option value="" disabled>
                        Select class...
                      </option>
                      {classSections.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.grade}, Section {s.section}
                        </option>
                      ))}
                    </Select>
                    {errors.classId && <p className="mt-1.5 text-sm text-critical">{errors.classId.message}</p>}
                  </>
                )}
              </Field>
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Portal Access</p>
            <p className="mt-2 text-sm text-muted">
              A student login (and a parent login, if a guardian email is given) is created automatically for any email
              address entered above — no role assignment needed. Roles are fixed: students get the Student role,
              guardians the Parent role.
            </p>
          </div>

          <div className="border-t border-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Fee Structure</p>
            {effectiveGradeId ? (
              <>
                <p className="mt-1 text-xs text-muted">
                  Starts from {grade?.grade ?? "the selected class"}&apos;s default fee heads. Remove what does not apply to this
                  student, adjust amounts, or add a custom fee — changeable anytime from their profile.
                </p>
                <div className="mt-3 space-y-3">
                  {feeRows.map((row) => (
                    <div key={row.key} className="grid grid-cols-[1fr_140px_auto] items-end gap-3">
                      <Field label="Fee Head">
                        <Input
                          placeholder="e.g. Tuition Fee"
                          value={row.label}
                          onChange={(e) => updateFeeRow(row.key, { label: e.target.value })}
                        />
                      </Field>
                      <Field label="Amount">
                        <Input
                          type="number"
                          value={row.amount}
                          onChange={(e) => updateFeeRow(row.key, { amount: Number(e.target.value) || 0 })}
                        />
                      </Field>
                      <button
                        type="button"
                        aria-label={`Remove ${row.label || "fee head"}`}
                        onClick={() => removeFeeRow(row.key)}
                        className="mb-0.5 rounded-lg p-2.5 text-slate-400 hover:bg-critical-bg hover:text-critical"
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  ))}
                  {feeRows.length === 0 && (
                    <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
                      <p>No fee heads are configured for {grade?.grade ?? "this grade"} yet — this student will not be billed unless you add one below.</p>
                      <Link
                        href="/super-admin/settings/subjects-fee"
                        className="mt-2 inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-700"
                      >
                        <Icon name="settings" size={14} />
                        Go manage this grade&apos;s fee structure
                      </Link>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={addFeeRow}
                  className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700"
                >
                  <Icon name="plus" size={14} />
                  Add Fee Head
                </button>
                <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                  <span className="text-sm font-semibold text-navy-900">Total</span>
                  <span className="text-lg font-bold text-navy-900">PKR {feeTotal.toLocaleString()}</span>
                </div>
              </>
            ) : (
              <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-muted">Select a class above to configure fees.</p>
            )}
          </div>

          {submitError && (
            <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{submitError}</p>
          )}
        </form>
      </Modal>

      <CredentialsModal
        open={credentialAccounts.length > 0}
        onClose={() => setCredentialAccounts([])}
        accounts={credentialAccounts}
        emailAttempted={emailAttempted}
      />
    </>
  );
}
