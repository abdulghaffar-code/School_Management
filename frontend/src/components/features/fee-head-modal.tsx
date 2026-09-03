"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import type { FeeHead } from "@/lib/types";

export function FeeHeadModal({
  open,
  feeHead,
  onClose,
  onSave,
  onRemove,
}: {
  open: boolean;
  feeHead: FeeHead | null;
  onClose: () => void;
  onSave: (feeHead: FeeHead) => void;
  onRemove?: (feeHead: FeeHead) => void;
}) {
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");

  useEffect(() => {
    if (open) {
      setLabel(feeHead?.label ?? "");
      setAmount(feeHead ? String(feeHead.amount) : "");
    }
  }, [open, feeHead]);

  const handleSave = () => {
    if (!label.trim()) return;
    onSave({ id: feeHead?.id ?? `fee-${Date.now().toString(36)}`, label: label.trim(), amount: Number(amount) || 0 });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={feeHead ? "Edit Fee Head" : "Add Fee Head"}
      description={feeHead ? "Update this fee head's name and amount." : "Add a new fee head to this grade's fee structure."}
      width="max-w-md"
      footer={
        <>
          {feeHead && onRemove && (
            <Button
              variant="danger"
              className="mr-auto"
              onClick={() => {
                onRemove(feeHead);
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
            {feeHead ? "Save Changes" : "Add Fee Head"}
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <Field label="Fee Head" required>
          <Input placeholder="e.g. Tuition Fee" value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        <Field label="Amount" required>
          <Input type="number" placeholder="e.g. 800" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
