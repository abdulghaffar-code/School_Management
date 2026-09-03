"use client";

import { Modal } from "@/components/ui/modal";
import { Icon } from "@/components/ui/icon";

/** The first step of "New Registration" — asks whether the admin is
 * registering a staff member or a student before opening the relevant
 * existing form (AddTeacherModal / AddStudentModal), instead of always
 * dropping straight into the Students Directory. */
export function RegistrationChooserModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (kind: "staff" | "student") => void;
}) {
  if (!open) return null;

  return (
    <Modal open={open} onClose={onClose} title="New Registration" description="What would you like to register?" width="max-w-lg">
      <div className="grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onPick("student")}
          className="flex flex-col items-center gap-3 rounded-xl border border-border p-6 text-center hover:border-brand-300 hover:bg-brand-50/40"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <Icon name="cap" size={22} />
          </span>
          <span className="text-base font-bold text-navy-900">Add Student</span>
          <span className="text-sm text-muted">Enroll a new student and set up their portal access.</span>
        </button>
        <button
          type="button"
          onClick={() => onPick("staff")}
          className="flex flex-col items-center gap-3 rounded-xl border border-border p-6 text-center hover:border-brand-300 hover:bg-brand-50/40"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <Icon name="user-plus" size={22} />
          </span>
          <span className="text-base font-bold text-navy-900">Add Staff</span>
          <span className="text-sm text-muted">Add a new teacher and assign their department and subjects.</span>
        </button>
      </div>
    </Modal>
  );
}
