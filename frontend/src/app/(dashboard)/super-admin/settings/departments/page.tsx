"use client";

import { useState } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Avatar } from "@/components/ui/avatar";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { useToast, Toast } from "@/components/ui/toast";
import { useDepartments, useCreateDepartment } from "@/lib/api/departments";
import { useTeachers } from "@/lib/api/teachers";
import { useActiveCampusFilter } from "@/lib/session";
import { ApiError } from "@/lib/api-client";

const schema = z.object({
  name: z.string().trim().min(1, "Department name is required"),
  code: z.string().trim().min(1, "Department code is required"),
  headTeacherId: z.string().optional(),
  description: z.string().trim().min(1, "Description is required"),
});

type FormValues = z.infer<typeof schema>;

export default function DepartmentManagementPage() {
  const { data: departments = [], isLoading } = useDepartments();
  // Only the active campus's teachers can be appointed head of a
  // department — mirrors the campus badge in the Topbar.
  const campusId = useActiveCampusFilter();
  const { data: teachers = [] } = useTeachers(campusId ? { campusId } : {});
  const createDepartment = useCreateDepartment();
  const [submitError, setSubmitError] = useState("");
  const { toast, showToast, dismiss } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError("");
    try {
      const dep = await createDepartment.mutateAsync({
        name: values.name,
        code: values.code.toUpperCase(),
        headTeacherId: values.headTeacherId || undefined,
        description: values.description,
      });
      showToast("Department saved", `${dep.name} has been added to the directory.`);
      reset();
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Unable to save the department. Please try again.");
    }
  });

  return (
    <div>
      <SettingsTabs />
      <PageHeader title="Department Management" description="Create, configure, and manage institutional departments and assign department heads" />

      <Card className="mb-6 bg-brand-50/60">
        <CardHeader>
          <CardTitle>Add or Edit Department</CardTitle>
        </CardHeader>
        <form onSubmit={onSubmit} noValidate>
          <CardBody className="grid gap-5 sm:grid-cols-2">
            <Field label="Department Name" required>
              <Input placeholder="e.g., Mathematics" {...register("name")} />
              {errors.name && <p className="mt-1.5 text-sm text-critical">{errors.name.message}</p>}
            </Field>
            <Field label="Department Code" required>
              <Input placeholder="E.G., MATH" {...register("code")} />
              {errors.code && <p className="mt-1.5 text-sm text-critical">{errors.code.message}</p>}
            </Field>
            <Field label="Head of Department" className="sm:col-span-2">
              <Select defaultValue="" {...register("headTeacherId")}>
                <option value="">Unassigned</option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Description" required className="sm:col-span-2">
              <Textarea placeholder="Brief overview of the department's focus..." {...register("description")} />
              {errors.description && <p className="mt-1.5 text-sm text-critical">{errors.description.message}</p>}
            </Field>
          </CardBody>
          <div className="px-6 pb-6">
            {submitError && (
              <p className="mb-4 rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{submitError}</p>
            )}
            <Button type="submit" className="w-full" disabled={createDepartment.isPending}>
              <Icon name="save" size={15} />
              {createDepartment.isPending ? "Saving..." : "Save Department"}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <div className="flex items-center justify-between border-b border-border px-6 py-5">
          <CardTitle>Departments Directory</CardTitle>
        </div>
        {isLoading ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading departments...</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Department</Th>
                <Th>Code</Th>
                <Th>Head of Dept.</Th>
                <Th>Staff</Th>
              </tr>
            </THead>
            <tbody>
              {departments.map((dep) => (
                <Tr key={dep.id}>
                  <Td className="font-semibold">{dep.name}</Td>
                  <Td>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-navy-900">{dep.code}</span>
                  </Td>
                  <Td>
                    <span className="flex items-center gap-2.5">
                      <Avatar seed={dep.headPhotoSeed} size={28} />
                      {dep.headName}
                    </span>
                  </Td>
                  <Td>{dep.staffCount}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
