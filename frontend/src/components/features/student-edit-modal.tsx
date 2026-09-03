"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useUpdateStudent } from "@/lib/api/students";
import { ApiError } from "@/lib/api-client";
import { formatDisplayDate } from "@/lib/format";
import type { Student } from "@/lib/types";

export function StudentEditModal({
  student,
  onClose,
  onSave,
}: {
  student: Student | null;
  onClose: () => void;
  onSave: (updated: Student) => void;
}) {
  const updateStudent = useUpdateStudent();
  const [submitError, setSubmitError] = useState("");
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<"MALE" | "FEMALE">("MALE");
  const [guardianName, setGuardianName] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (student) {
      setSubmitError("");
      setName(student.name);
      setDob(formatDisplayDate(student.dob));
      setGender(student.gender === "Female" ? "FEMALE" : "MALE");
      setGuardianName(student.guardianName);
      setContact(student.contact);
      setEmail(student.email);
    }
  }, [student]);

  if (!student) return null;

  const handleSave = async () => {
    setSubmitError("");
    try {
      const updated = await updateStudent.mutateAsync({
        id: student.id,
        input: { name, dob: dob || undefined, gender, guardianName, guardianPhone: contact, guardianEmail: email },
      });
      onSave(updated);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "Unable to save changes. Please try again.");
    }
  };

  return (
    <Modal
      open={!!student}
      onClose={onClose}
      title="Edit Student Profile"
      description="Update personal and guardian contact details for this student."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={updateStudent.isPending}>
            <Icon name="save" size={15} />
            {updateStudent.isPending ? "Saving..." : "Save Changes"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full Name" required className="sm:col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Date of Birth">
          <Input value={dob} onChange={(e) => setDob(e.target.value)} placeholder="e.g., 15 Mar 2008" />
        </Field>
        <Field label="Gender">
          <Select value={gender} onChange={(e) => setGender(e.target.value as "MALE" | "FEMALE")}>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
          </Select>
        </Field>
        <Field label="Guardian Name" className="sm:col-span-2">
          <Input value={guardianName} onChange={(e) => setGuardianName(e.target.value)} />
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
