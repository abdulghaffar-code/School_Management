import type { HTMLAttributes } from "react";

type Tone = "good" | "warning" | "critical" | "info" | "neutral" | "dark";

const toneClasses: Record<Tone, string> = {
  good: "bg-good-bg text-good",
  warning: "bg-warning-bg text-warning",
  critical: "bg-critical-bg text-critical",
  info: "bg-info-bg text-info",
  neutral: "bg-slate-100 text-slate-600",
  dark: "bg-navy-900 text-white",
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  dot?: boolean;
}

export function Badge({ tone = "neutral", dot = false, className = "", children, ...props }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${toneClasses[tone]} ${className}`}
      {...props}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

export function feeStatusTone(status: string): Tone {
  if (status === "Paid" || status === "Success" || status === "Delivered" || status === "Cleared" || status === "Present") return "good";
  if (status === "Pending" || status === "Late" || status === "Partially Paid") return "warning";
  if (status === "Overdue" || status === "Failed" || status === "Absent") return "critical";
  return "neutral";
}
