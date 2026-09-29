"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useUpdateStudent } from "@/lib/api/students";
import { useClassSections } from "@/lib/api/classSections";
import { useCampuses } from "@/lib/api/campuses";
import { classLabel } from "@/lib/class-label";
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
  const { data: campuses = [] } = useCampuses();
  // Class options follow the selected campus — ClassSection is campus-scoped,
  // so the dropdown only ever offers classes that actually belong to it.
  const [campusId, setCampusId] = useState("");
  const { data: sections = [] } = useClassSections(campusId ? { campusId } : {});
  const [submitError, setSubmitError] = useState("");
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<"MALE" | "FEMALE">("MALE");
  const [classSectionId, setClassSectionId] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [enrollmentDate, setEnrollmentDate] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [studentContact, setStudentContact] = useState("");
  const [studentEmail, setStudentEmail] = useState("");

  useEffect(() => {
    if (student) {
      setSubmitError("");
      setName(student.name);
      setDob(formatDisplayDate(student.dob));
      setGender(student.gender === "Female" ? "FEMALE" : "MALE");
      setCampusId(student.campusId);
      setClassSectionId(student.classId);
      setRollNo(student.rollNo);
      setEnrollmentDate(formatDisplayDate(student.enrollmentDate));
      setGuardianName(student.guardianName);
      setContact(student.contact);
      setEmail(student.email);
      setStudentContact(student.studentContact ?? "");
      setStudentEmail(student.studentEmail ?? "");
    }
  }, [student]);

  if (!student) return null;

  const campusChanged = campusId !== student.campusId;
  const sectionChanged = classSectionId !== student.classId;

  const handleSave = async () => {
    setSubmitError("");
    try {
      const updated = await updateStudent.mutateAsync({
        id: student.id,
        input: {
          name,
          dob: dob || undefined,
          gender,
          // A campus move requires the new class to ride along (backend
          // enforces the pair) — send both whenever either changes.
          ...(campusChanged || sectionChanged ? { campusId, classSectionId } : {}),
          ...(rollNo !== student.rollNo ? { rollNo } : {}),
          ...(enrollmentDate !== formatDisplayDate(student.enrollmentDate) ? { enrollmentDate: enrollmentDate || undefined } : {}),
          guardianName,
          guardianPhone: contact,
          guardianEmail: email,
          studentContact: studentContact || undefined,
          studentEmail: studentEmail || undefined,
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
      open={!!student}
      onClose={onClose}
      title="Edit Student Profile"
      description="Update enrollment, personal, and guardian contact details for this student."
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
        <Field label="Campus" hint={campusChanged ? "Changing campus also requires choosing the new class below." : undefined}>
          <Select value={campusId} onChange={(e) => setCampusId(e.target.value)}>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Class" hint={sectionChanged ? "Roll number is re-checked against the new class." : undefined}>
          <Select value={classSectionId} onChange={(e) => setClassSectionId(e.target.value)}>
            {sections
              .filter((s) => s.campusId === campusId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {classLabel(s.grade, s.section)}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Roll Number">
          <Input value={rollNo} onChange={(e) => setRollNo(e.target.value)} />
        </Field>
        <Field label="Joining Date">
          <Input value={enrollmentDate} onChange={(e) => setEnrollmentDate(e.target.value)} placeholder="e.g., 15 Mar 2024" />
        </Field>
        <Field label="Guardian Name" className="sm:col-span-2">
          <Input value={guardianName} onChange={(e) => setGuardianName(e.target.value)} />
        </Field>
        <Field label="Guardian Contact">
          <Input icon="phone" value={contact} onChange={(e) => setContact(e.target.value)} />
        </Field>
        <Field label="Guardian Email">
          <Input icon="mail" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Student Contact">
          <Input icon="phone" value={studentContact} onChange={(e) => setStudentContact(e.target.value)} />
        </Field>
        <Field label="Student Email" hint={studentEmail && !student.userId ? "Saving this creates the student's portal login." : undefined}>
          <Input icon="mail" value={studentEmail} onChange={(e) => setStudentEmail(e.target.value)} />
        </Field>
      </div>
      {submitError && (
        <p className="mt-4 rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{submitError}</p>
      )}
    </Modal>
  );
}
