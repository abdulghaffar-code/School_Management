"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon, type IconName } from "@/components/ui/icon";
import type { GradeSubject } from "@/lib/types";

const ICON_OPTIONS: { value: IconName; label: string }[] = [
  { value: "calculator", label: "Calculator" },
  { value: "atom", label: "Atom" },
  { value: "flask", label: "Flask" },
  { value: "book", label: "Book" },
  { value: "globe", label: "Globe" },
  { value: "bar-chart", label: "Bar Chart" },
  { value: "landmark", label: "Landmark" },
  { value: "cap", label: "Graduation Cap" },
];

export function SubjectModal({
  open,
  subject,
  onClose,
  onSave,
  onRemove,
}: {
  open: boolean;
  subject: GradeSubject | null;
  onClose: () => void;
  onSave: (subject: GradeSubject) => void;
  onRemove?: (subject: GradeSubject) => void;
}) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<IconName>("book");

  useEffect(() => {
    if (open) {
      setName(subject?.name ?? "");
      setIcon((subject?.icon as IconName) ?? "book");
    }
  }, [open, subject]);

  const handleSave = () => {
    if (!name.trim()) return;
    onSave({ id: subject?.id ?? `sub-${Date.now().toString(36)}`, name: name.trim(), icon });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={subject ? "Edit Subject" : "Add Subject"}
      description={subject ? "Update this subject's name and icon." : "Add a new subject to this grade."}
      footer={
        <>
          {subject && onRemove && (
            <Button
              variant="danger"
              className="mr-auto"
              onClick={() => {
                onRemove(subject);
                onClose();
              }}
            >
              <Icon name="trash" size={15} />
              Remove
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave}>
            <Icon name="save" size={15} />
            {subject ? "Save Changes" : "Add Subject"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Subject Name" required className="sm:col-span-2">
          <Input placeholder="e.g. Mathematics" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Icon" className="sm:col-span-2">
          <Select value={icon} onChange={(e) => setIcon(e.target.value as IconName)}>
            {ICON_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}
