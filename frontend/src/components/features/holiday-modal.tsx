"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { DatePicker } from "@/components/ui/date-picker";
import { Icon } from "@/components/ui/icon";
import { useCreateHoliday, useUpdateHoliday, useDeleteHoliday } from "@/lib/api/holidays";
import { ApiError } from "@/lib/api-client";
import type { Holiday } from "@/lib/types";

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function HolidayModal({
  open,
  holiday,
  onClose,
  onSaved,
  onRemoved,
}: {
  open: boolean;
  holiday: Holiday | null;
  onClose: () => void;
  onSaved: (name: string) => void;
  onRemoved: (name: string) => void;
}) {
  const createHoliday = useCreateHoliday();
  const updateHoliday = useUpdateHoliday();
  const deleteHoliday = useDeleteHoliday();
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setDate(holiday?.date ?? todayIso());
      setName(holiday?.name ?? "");
      setDescription(holiday?.description ?? "");
      setError("");
    }
  }, [open, holiday]);

  const isPending = createHoliday.isPending || updateHoliday.isPending || deleteHoliday.isPending;

  const handleSave = async () => {
    setError("");
    if (!date) {
      setError("Select a date.");
      return;
    }
    if (!name.trim()) {
      setError("Enter a holiday name.");
      return;
    }
    try {
      if (holiday) {
        await updateHoliday.mutateAsync({ id: holiday.id, input: { date, name: name.trim(), description: description.trim() || undefined } });
      } else {
        await createHoliday.mutateAsync({ date, name: name.trim(), description: description.trim() || undefined });
      }
      onSaved(name.trim());
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to save this holiday. Please try again.");
    }
  };

  const handleRemove = async () => {
    if (!holiday) return;
    setError("");
    try {
      await deleteHoliday.mutateAsync(holiday.id);
      onRemoved(holiday.name);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to remove this holiday. Please try again.");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={holiday ? "Edit Holiday" : "Add Holiday"}
      description={holiday ? "Update this holiday's date or details." : "Mark a date as a school holiday — attendance cannot be marked for it."}
      width="max-w-md"
      footer={
        <>
          {holiday && (
            <Button variant="danger" className="mr-auto" onClick={handleRemove} disabled={isPending}>
              <Icon name="trash" size={15} />
              Remove
            </Button>
          )}
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isPending}>
            <Icon name="save" size={15} />
            {isPending ? "Saving..." : holiday ? "Save Changes" : "Add Holiday"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <Field label="Date" required>
          <DatePicker value={date} onChange={setDate} />
        </Field>
        <Field label="Holiday Name" required>
          <Input placeholder="e.g. Eid ul Fitr" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Description (optional)">
          <Textarea placeholder="Any additional notes..." value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
      </div>
    </Modal>
  );
}
