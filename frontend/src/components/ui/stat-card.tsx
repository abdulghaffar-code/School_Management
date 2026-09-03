import { Card } from "./card";
import { Icon, type IconName } from "./icon";

export function StatCard({
  label,
  value,
  icon,
  trend,
  trendTone = "good",
  iconTone = "info",
  helper,
}: {
  label: string;
  value: string;
  icon?: IconName;
  trend?: string;
  trendTone?: "good" | "critical" | "neutral";
  iconTone?: "info" | "good" | "warning" | "critical";
  helper?: string;
}) {
  const trendClasses =
    trendTone === "good"
      ? "bg-good-bg text-good"
      : trendTone === "critical"
        ? "bg-critical-bg text-critical"
        : "bg-slate-100 text-slate-600";

  const iconClasses =
    iconTone === "good"
      ? "bg-good-bg text-good"
      : iconTone === "warning"
        ? "bg-warning-bg text-warning"
        : iconTone === "critical"
          ? "bg-critical-bg text-critical"
          : "bg-info-bg text-info";

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        {icon && (
          <span className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${iconClasses}`}>
            <Icon name={icon} size={18} />
          </span>
        )}
        {trend && (
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${trendClasses}`}>
            {trend}
          </span>
        )}
      </div>
      <p className="mt-4 text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-navy-900">{value}</p>
      {helper && <p className="mt-1 text-xs text-muted">{helper}</p>}
    </Card>
  );
}
