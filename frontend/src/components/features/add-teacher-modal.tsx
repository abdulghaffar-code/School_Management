"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { DatePicker } from "@/components/ui/date-picker";
import { Icon } from "@/components/ui/icon";
import { CredentialsModal, type CredentialAccount } from "@/components/ui/credentials-modal";
import { useCampuses } from "@/lib/api/campuses";
import { useDepartments } from "@/lib/api/departments";
import { useRoles } from "@/lib/api/roles";
import { useCreateTeacher } from "@/lib/api/teachers";
import { useSubjects } from "@/lib/api/subjects";
import { ApiError } from "@/lib/api-client";
import { useSession } from "@/lib/session";
import type { Teacher } from "@/lib/types";

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const schema = z.object({
  name: z.string().min(1, "Full name is required"),
  gender: z.enum(["MALE", "FEMALE"]),
  departmentId: z.string().min(1, "Please select a department"),
  campusId: z.string().min(1, "Please select a campus"),
  joiningDate: z.string().optional(),
  contact: z.string().optional(),
  email: z.string().optional(),
  salaryAmount: z.string().optional(),
  roleId: z.string().min(1, "Please select a role"),
});

type FormValues = z.infer<typeof schema>;

export function AddTeacherModal({
  open,
  onClose,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  onAdded: (teacher: Teacher) => void;
}) {
  const { data: campuses = [] } = useCampuses();
  const { data: departments = [] } = useDepartments();
  const { data: roles = [] } = useRoles();
  const { data: subjects = [] } = useSubjects();
  const createTeacher = useCreateTeacher();
  const [credentialAccounts, setCredentialAccounts] = useState<CredentialAccount[]>([]);
  const [emailAttempted, setEmailAttempted] = useState(true);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState("");
  const { user } = useSession();
  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { gender: "MALE", joiningDate: todayIso() },
  });

  // Pre-select the admin's currently active campus (see the Topbar campus
  // switcher) as a convenience default — still freely changeable, and does
  // not affect what a cross-campus role can actually see/create elsewhere.
  useEffect(() => {
    if (open && user?.campusId) setValue("campusId", user.campusId);
  }, [open, user, setValue]);

  const toggleSubject = (name: string) => {
    setSelectedSubjects((prev) => (prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]));
  };

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError("");
    const teacherRole = roles.find((r) => r.id === values.roleId);
    try {
      const { teacher, credentials, emailAttempted: attempted } = await createTeacher.mutateAsync({
        name: values.name,
        gender: values.gender,
        departmentId: values.departmentId,
        campusId: values.campusId,
        joiningDate: values.joiningDate || undefined,
        teacherContact: values.contact?.trim() || undefined,
        teacherEmail: values.email?.trim() || undefined,
        subjects: selectedSubjects,
        salaryAmount: values.salaryAmount ? Number(values.salaryAmount) : undefined,
        roleId: values.roleId,
      });

      onAdded(teacher);
      reset({ gender: "MALE", joiningDate: todayIso() });
      setSelectedSubjects([]);
      onClose();

      if (credentials.length > 0) {
        setEmailAttempted(attempted);
        setCredentialAccounts(credentials.map((c) => ({ ...c, roleName: c.roleName || teacherRole?.name || "Teachers" })));
      }
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Unable to add the teacher. Please try again.");
    }
  });

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Add New Teacher"
        description="Enter teacher credentials and assign to a department"
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={onSubmit} disabled={createTeacher.isPending}>
              <Icon name="user-plus" size={15} />
              {createTeacher.isPending ? "Saving..." : "Save Teacher"}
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
              <Field label="Gender">
                <Select {...register("gender")}>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                </Select>
              </Field>
              <Field label="Phone Number">
                <Input placeholder="+1 (555) 000 0000" {...register("contact")} />
              </Field>
              <Field label="Email Address" hint="A login email will be sent here." className="sm:col-span-2">
                <Input type="email" placeholder="teacher@example.com" {...register("email")} />
              </Field>
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Professional Details</p>
            <div className="mt-3 grid gap-5 sm:grid-cols-2">
              <Field label="Campus" required>
                <Select defaultValue="" {...register("campusId")}>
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
              <Field label="Department" required>
                <Select defaultValue="" {...register("departmentId")}>
                  <option value="" disabled>
                    Select department...
                  </option>
                  {departments.map((dep) => (
                    <option key={dep.id} value={dep.id}>
                      {dep.name}
                    </option>
                  ))}
                </Select>
                {errors.departmentId && <p className="mt-1.5 text-sm text-critical">{errors.departmentId.message}</p>}
              </Field>
              <Field label="Joining Date">
                <Controller
                  name="joiningDate"
                  control={control}
                  render={({ field }) => (
                    <DatePicker value={field.value} onChange={field.onChange} placeholder="Select joining date" />
                  )}
                />
              </Field>
              <Field label="Subjects" hint="Click to select every subject this teacher teaches." className="sm:col-span-2">
                {subjects.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted">
                    No subjects configured yet. Add them under Settings, Subjects and Fee.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {subjects.map((subject) => {
                      const selected = selectedSubjects.includes(subject.name);
                      return (
                        <button
                          key={subject.id}
                          type="button"
                          onClick={() => toggleSubject(subject.name)}
                          className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                            selected
                              ? "border-brand-500 bg-brand-500 text-white"
                              : "border-border bg-white text-navy-900 hover:border-brand-300"
                          }`}
                        >
                          {subject.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </Field>
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Portal Access</p>
            <div className="mt-3 grid gap-5 sm:grid-cols-2">
              <Field label="Assigned Role" required hint="Same roles as Settings, Role and Permissions." className="sm:col-span-2">
                <Select defaultValue="" {...register("roleId")}>
                  <option value="" disabled>
                    Select role...
                  </option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </Select>
                {errors.roleId && <p className="mt-1.5 text-sm text-critical">{errors.roleId.message}</p>}
              </Field>
            </div>
          </div>

          <div className="border-t border-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Salary Setup</p>
            <div className="mt-3 grid gap-5 sm:grid-cols-2">
              <Field label="Monthly Salary Amount">
                <Input type="number" placeholder="e.g. 4000" {...register("salaryAmount")} />
              </Field>
            </div>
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
