"use client";

import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/modal";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Icon, type IconName } from "@/components/ui/icon";
import type { ActivityLogEntry } from "@/lib/types";

export function ActivityLogModal({
  open,
  onClose,
  entries,
}: {
  open: boolean;
  onClose: () => void;
  entries: ActivityLogEntry[];
}) {
  const router = useRouter();

  const handleSelect = (entry: ActivityLogEntry) => {
    if (!entry.href) return;
    onClose();
    const url = entry.highlightId
      ? `${entry.href}?highlight=${encodeURIComponent(entry.highlightId)}`
      : entry.href;
    router.push(url);
  };

  return (
    <Modal open={open} onClose={onClose} title="Recent Activity" description="Every recent system event, newest first." width="max-w-xl">
      <div className="divide-y divide-border">
        {entries.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handleSelect(item)}
            disabled={!item.href}
            className="flex w-full items-center justify-between gap-4 py-4 text-left first:pt-0 last:pb-0 disabled:cursor-default enabled:hover:bg-slate-50 enabled:-mx-2 enabled:px-2 enabled:rounded-lg"
          >
            <div className="flex items-center gap-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                <Icon name={item.icon as IconName} size={16} />
              </span>
              <div>
                <p className="text-sm font-semibold text-navy-900">{item.title}</p>
                <p className="text-xs text-muted">{item.detail}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-muted sm:block">{item.time}</span>
              <Badge tone={feeStatusTone(item.status)}>{item.status}</Badge>
              {item.href && <Icon name="chevron-right" size={16} className="text-slate-400" />}
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}
