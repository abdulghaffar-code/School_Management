"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "./icon";

export interface ToastState {
  id: number;
  title: string;
  description?: string;
  tone: "good" | "critical";
}

export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((title: string, description?: string, tone: "good" | "critical" = "good") => {
    setToast({ id: Date.now(), title, description, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  return { toast, showToast, dismiss: () => setToast(null) };
}

export function Toast({ toast, onDismiss }: { toast: ToastState | null; onDismiss: () => void }) {
  if (!toast) return null;
  const isGood = toast.tone === "good";
  return (
    <div className="fixed bottom-6 right-6 z-[60] flex w-full max-w-sm items-start gap-3 rounded-xl border border-border bg-white p-4 shadow-lg">
      <span
        className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          isGood ? "bg-good-bg text-good" : "bg-critical-bg text-critical"
        }`}
      >
        <Icon name={isGood ? "check-circle" : "alert-triangle"} size={16} />
      </span>
      <div className="flex-1">
        <p className="text-sm font-semibold text-navy-900">{toast.title}</p>
        {toast.description && <p className="mt-0.5 text-sm text-muted">{toast.description}</p>}
      </div>
      <button type="button" onClick={onDismiss} className="text-slate-400 hover:text-navy-900" aria-label="Dismiss notification">
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
