"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon, type IconName } from "@/components/ui/icon";
import type { GradeSubjectFeeConfig } from "@/lib/types";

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

/**
 * Bulk "keep adding" panel for the Subjects & Fee Setup page: pick a class
 * once, then every Add keystroke stays right here — the row resets for the
 * next entry instead of a modal closing and reopening for each subject or
 * fee head, which is what made filling out a whole class's configuration
 * feel so repetitive. Each entry saves immediately via the same
 * updateGrade path the per-class modals use, so partial progress is never
 * lost.
 */
export function QuickAddPanel({
  configs,
  onSaveSubject,
  onSaveFee,
  busy,
}: {
  configs: GradeSubjectFeeConfig[];
  onSaveSubject: (gradeId: string, subject: { name: string; icon: string }) => Promise<void>;
  onSaveFee: (gradeId: string, fee: { label: string; amount: number }) => Promise<void>;
  busy: boolean;
}) {
  const [gradeId, setGradeId] = useState("");
  const selected = configs.find((c) => c.id === gradeId);

  // Subject form state
  const [subjectName, setSubjectName] = useState("");
  const [subjectIcon, setSubjectIcon] = useState<string>("book");
  // Fee form state
  const [feeLabel, setFeeLabel] = useState("");
  const [feeAmount, setFeeAmount] = useState("");
  const [error, setError] = useState("");

  const addSubject = async () => {
    setError("");
    const name = subjectName.trim();
    if (!selected) {
      setError("Pick a class first.");
      return;
    }
    if (!name) {
      setError("Enter the subject name.");
      return;
    }
    try {
      await onSaveSubject(selected.id, { name, icon: subjectIcon });
      // Reset only the name — the icon usually repeats across subjects of
      // the same sitting less often than the flow repeats, but keeping the
      // chosen icon avoids re-picking when adding several subjects that
      // share it; name always clears for the next entry.
      setSubjectName("");
    } catch {
      // onSaveSubject already surfaced the error as a toast.
    }
  };

  const addFee = async () => {
    setError("");
    const label = feeLabel.trim();
    const amount = Number(feeAmount);
    if (!selected) {
      setError("Pick a class first.");
      return;
    }
    if (!label) {
      setError("Enter the fee head label.");
      return;
    }
    if (!feeAmount || Number.isNaN(amount) || amount < 0) {
      setError("Enter a valid amount.");
      return;
    }
    try {
      await onSaveFee(selected.id, { label, amount });
      setFeeLabel("");
      setFeeAmount("");
    } catch {
      // onSaveFee already surfaced the error as a toast.
    }
  };

  return (
    <Card className="mb-6 p-5">
      <div className="flex items-center gap-2">
        <Icon name="rocket" size={16} className="text-brand-600" />
        <p className="text-sm font-bold text-navy-900">Quick Add</p>
        <p className="hidden text-xs text-muted sm:block">— pick a class once, then keep adding subjects and fees one after another.</p>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div className="rounded-lg border border-border p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Add Subject</p>
          <div className="mt-3 space-y-3">
            <Field label="Class">
              <Select value={gradeId} onChange={(e) => setGradeId(e.target.value)}>
                <option value="">Select class...</option>
                {configs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.grade}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
              <Field label="Subject Name" required>
                <Input
                  placeholder="e.g. Mathematics"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSubject();
                    }
                  }}
                />
              </Field>
              <Field label="Icon">
                <Select value={subjectIcon} onChange={(e) => setSubjectIcon(e.target.value)}>
                  {ICON_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Button className="w-full" onClick={addSubject} disabled={busy}>
              <Icon name="plus" size={14} />
              Add Subject{selected?.grade ? ` to ${selected.grade}` : ""}
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-border p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Add Fee Head</p>
          <div className="mt-3 space-y-3">
            <Field label="Class">
              <Select value={gradeId} onChange={(e) => setGradeId(e.target.value)}>
                <option value="">Select class...</option>
                {configs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.grade}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
              <Field label="Fee Head" required>
                <Input
                  placeholder="e.g. Monthly Tuition"
                  value={feeLabel}
                  onChange={(e) => setFeeLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addFee();
                    }
                  }}
                />
              </Field>
              <Field label="Amount (PKR)" required>
                <Input
                  type="number"
                  min="0"
                  placeholder="e.g. 1500"
                  value={feeAmount}
                  onChange={(e) => setFeeAmount(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addFee();
                    }
                  }}
                />
              </Field>
            </div>
            <Button className="w-full" onClick={addFee} disabled={busy}>
              <Icon name="plus" size={14} />
              Add Fee{selected?.grade ? ` to ${selected.grade}` : ""}
            </Button>
          </div>
        </div>
      </div>

      {error && <p className="mt-3 rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
    </Card>
  );
}
