"use client";

import { useAccess, can } from "@/lib/access";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useDepartments } from "@/lib/api/departments";
import { useRoles } from "@/lib/api/roles";
import { useUpdateTeacher } from "@/lib/api/teachers";
import { ApiError } from "@/lib/api-client";
import { formatDisplayDate } from "@/lib/format";
import type { Teacher } from "@/lib/types";

export function TeacherEditModal({
  teacher,
  onClose,
  onSave,
}: {
  teacher: Teacher | null;
  onClose: () => void;
  onSave: (updated: Teacher) => void;
}) {
  const { data: departments = [] } = useDepartments();
  const { data: roles = [] } = useRoles();
  const { data: access } = useAccess();
  const assignRole = can(access, "settings", "edit") && can(access, "settings.rolesAndPermissions", "edit");
  const updateTeacher = useUpdateTeacher();
  const [submitError, setSubmitError] = useState("");

  const [name, setName] = useState("");
  const [gender, setGender] = useState<"MALE" | "FEMALE">("MALE");
  const [departmentId, setDepartmentId] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "ON_LEAVE">("ACTIVE");
  const [roleId, setRoleId] = useState("");
  const [subjects, setSubjects] = useState("");
  const [salaryAmount, setSalaryAmount] = useState("");

  useEffect(() => {
    if (teacher) {
      setSubmitError("");
      setName(teacher.name);
      setGender(teacher.gender === "Female" ? "FEMALE" : "MALE");
      setDepartmentId(departments.find((d) => d.name === teacher.department)?.id ?? "");
      setJoiningDate(formatDisplayDate(teacher.joiningDate));
      setContact(teacher.contact);
      setEmail(teacher.email);
      setStatus(teacher.status === "On Leave" ? "ON_LEAVE" : "ACTIVE");
      setRoleId(teacher.roleId ?? "");
      setSubjects(teacher.subjects.join(", "));
      setSalaryAmount(String(teacher.salaryAmount ?? ""));
    }
  }, [teacher, departments, roles]);

  if (!teacher) return null;

  const handleSave = async () => {
    setSubmitError("");
    try {
      const updated = await updateTeacher.mutateAsync({
        id: teacher.id,
        input: {
          name,
          gender,
          departmentId: departmentId || undefined,
          joiningDate,
          teacherContact: contact,
          teacherEmail: email,
          status,
          roleId: assignRole && roleId !== teacher.roleId ? roleId || undefined : undefined,
          subjects: subjects.split(",").map((s) => s.trim()).filter(Boolean),
          salaryAmount: Number(salaryAmount) !== teacher.salaryAmount ? Number(salaryAmount) || 0 : undefined,
        },
      });
      onSave(updated);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Unable to save changes. Please try again.");
    }
  };

  return (
    <Modal
      open={!!teacher}
      onClose={onClose}
      title="Edit Teacher Profile"
      description="Update personal, department, and portal access details for this teacher."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={updateTeacher.isPending}>
            <Icon name="save" size={15} />
            {updateTeacher.isPending ? "Saving..." : "Save Changes"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full Name" required className="sm:col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Gender">
          <Select value={gender} onChange={(e) => setGender(e.target.value as "MALE" | "FEMALE")}>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
          </Select>
        </Field>
        <Field label="Employment Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value as "ACTIVE" | "ON_LEAVE")}>
            <option value="ACTIVE">Active</option>
            <option value="ON_LEAVE">On Leave</option>
          </Select>
        </Field>
        <Field label="Department">
          <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            {departments.map((dep) => (
              <option key={dep.id} value={dep.id}>
                {dep.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Joining Date">
          <Input value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} placeholder="e.g., 15 Mar 2008" />
        </Field>
        <Field label="Subjects" hint="Separate multiple subjects with a comma." className="sm:col-span-2">
          <Input value={subjects} onChange={(e) => setSubjects(e.target.value)} placeholder="e.g. Physics, Chemistry" />
        </Field>
        <Field label="Assigned Role" hint="Same roles as Settings, Role and Permissions.">
          <Select disabled={!assignRole} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Monthly Salary Amount">
          <Input type="number" value={salaryAmount} onChange={(e) => setSalaryAmount(e.target.value)} placeholder="e.g. 4000" />
        </Field>
        <Field label="Primary Contact">
          <Input icon="phone" value={contact} onChange={(e) => setContact(e.target.value)} />
        </Field>
        <Field label="Email Address">
          <Input icon="mail" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
      </div>
      {submitError && (
        <p className="mt-4 rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{submitError}</p>
      )}
    </Modal>
  );
}
