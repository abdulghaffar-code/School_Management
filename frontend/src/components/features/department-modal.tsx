"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useCreateDepartment, useUpdateDepartment } from "@/lib/api/departments";
import { ApiError } from "@/lib/api-client";
import type { Department, Teacher } from "@/lib/types";

const schema = z.object({
  name: z.string().trim().min(1, "Department name is required"),
  code: z.string().trim().min(1, "Department code is required"),
  headTeacherId: z.string().optional(),
  description: z.string().trim().min(1, "Description is required"),
});

type FormValues = z.infer<typeof schema>;

export function DepartmentModal({
  open,
  department,
  teachers,
  onClose,
  onSaved,
}: {
  open: boolean;
  department: Department | null;
  teachers: Teacher[];
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const createDepartment = useCreateDepartment();
  const updateDepartment = useUpdateDepartment();
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", code: "", headTeacherId: "", description: "" },
  });

  useEffect(() => {
    if (open) {
      reset({
        name: department?.name ?? "",
        code: department?.code ?? "",
        headTeacherId: department?.headTeacherId ?? "",
        description: department?.description ?? "",
      });
      setError("");
    }
  }, [open, department, reset]);

  const isPending = createDepartment.isPending || updateDepartment.isPending;

  const onSubmit = handleSubmit(async (values) => {
    setError("");
    try {
      if (department) {
        // An empty head select means "unassign" — send null so the backend
        // clears headTeacherId instead of ignoring it.
        await updateDepartment.mutateAsync({
          id: department.id,
          input: {
            name: values.name,
            code: values.code.toUpperCase(),
            headTeacherId: values.headTeacherId || null,
            description: values.description,
          },
        });
      } else {
        await createDepartment.mutateAsync({
          name: values.name,
          code: values.code.toUpperCase(),
          headTeacherId: values.headTeacherId || undefined,
          description: values.description,
        });
      }
      onSaved(values.name.trim());
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to save the department. Please try again.");
    }
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={department ? "Edit Department" : "Add Department"}
      description={
        department
          ? `Update ${department.name}'s details, or appoint/reassign its head of department.`
          : "Create a department — a head can be appointed now or later via the edit option."
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" form="department-modal-form" disabled={isPending}>
            <Icon name="save" size={15} />
            {isPending ? "Saving..." : department ? "Save Changes" : "Add Department"}
          </Button>
        </>
      }
    >
      <form id="department-modal-form" onSubmit={onSubmit} noValidate className="grid gap-5 sm:grid-cols-2">
        <Field label="Department Name" required>
          <Input placeholder="e.g., Mathematics" {...register("name")} />
          {errors.name && <p className="mt-1.5 text-sm text-critical">{errors.name.message}</p>}
        </Field>
        <Field label="Department Code" required>
          <Input placeholder="E.G., MATH" {...register("code")} />
          {errors.code && <p className="mt-1.5 text-sm text-critical">{errors.code.message}</p>}
        </Field>
        <Field label="Head of Department" hint="Optional — only this campus's active teachers can be appointed." className="sm:col-span-2">
          <Select defaultValue="" {...register("headTeacherId")}>
            <option value="">Unassigned</option>
            {/* The stored head may be missing from the active-campus list
                (archived or cross-campus) — keep them selectable so the
                dropdown doesn't silently show "Unassigned". */}
            {department?.headTeacherId && !teachers.some((t) => t.id === department.headTeacherId) && (
              <option value={department.headTeacherId}>{department.headName} (current)</option>
            )}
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
        {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical sm:col-span-2">{error}</p>}
      </form>
    </Modal>
  );
}
