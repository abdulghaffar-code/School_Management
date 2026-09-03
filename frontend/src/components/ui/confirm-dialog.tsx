"use client";

import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

/** A reusable "Are you sure" confirmation dialog for destructive actions
 * such as deleting or archiving a record. Renders nothing when `open` is
 * false, so it can be mounted unconditionally near the page it belongs to. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = "Are you sure?",
  description,
  confirmLabel = "Delete",
  tone = "critical",
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  description?: string;
  confirmLabel?: string;
  tone?: "critical" | "brand";
}) {
  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={tone === "critical" ? "danger" : "primary"}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            <Icon name="trash" size={15} />
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3 rounded-lg bg-critical/5 p-4">
        <Icon name="alert-triangle" size={18} className="mt-0.5 shrink-0 text-critical" />
        <p className="text-sm text-navy-900">This action cannot be undone. Please confirm to proceed.</p>
      </div>
    </Modal>
  );
}
