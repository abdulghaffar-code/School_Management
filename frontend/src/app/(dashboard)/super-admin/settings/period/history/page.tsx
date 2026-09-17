"use client";

import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { usePeriodScheduleVersions } from "@/lib/api/timetable";
import { formatMonthYear, timeToMinutes, ALL_WEEKDAYS } from "@/lib/period-schedule";
import type { PeriodSlot } from "@/lib/types";

/**
 * Read-only archive of every superseded period schedule version. The
 * Academic Schedules page keeps this list off its main canvas (only the
 * currently-effective version belongs there) and links here instead, so
 * the working page stays uncluttered while old schedules remain
 * inspectable — viewing history is still occasionally useful; editing it
 * is impossible by design (period structure edits are already blocked by
 * the backend once assignments exist).
 */
export default function PeriodScheduleHistoryPage() {
  const { data: versions = [], isLoading } = usePeriodScheduleVersions();

  // The last version in ascending effective order is the one in effect
  // today — it's not history, it's the live schedule, so it stays on the
  // Academic Schedules page rather than appearing here.
  const pastVersions = versions.slice(0, -1);

  const renderPeriods = (periods: PeriodSlot[]) => (
    <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
      {periods.map((period, index) => (
        <div
          key={`${period.label}-${index}`}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border px-2 py-2.5 text-center text-xs ${
            period.isBreak ? "border-brand-200 bg-brand-50 text-brand-700" : "border-border text-navy-900"
          }`}
        >
          <p className="font-bold">{period.isBreak ? "Recess" : period.label}</p>
          <p>{period.start}</p>
          <p className="text-[10px] text-muted">{timeToMinutes(period.end) - timeToMinutes(period.start)}m</p>
        </div>
      ))}
    </div>
  );

  return (
    <div>
      <SettingsTabs />
      <PageHeader
        title="Period Schedule History"
        description="Read-only archive of superseded period schedules. The currently active schedule lives on Academic Schedules."
        actions={
          <Link href="/super-admin/settings/period">
            <Button variant="outline">
              <Icon name="arrow-left" size={15} />
              Back to Academic Schedules
            </Button>
          </Link>
        }
      />

      {isLoading ? (
        <p className="px-6 py-14 text-center text-sm text-muted">Loading schedule history...</p>
      ) : pastVersions.length === 0 ? (
        <EmptyState
          icon="history"
          title="No past schedules yet"
          description="When you add a new period schedule, the one it replaces moves here automatically."
        />
      ) : (
        <div className="space-y-4">
          {pastVersions.map((version) => {
            // Group per-day versions' periods by weekday; uniform versions
            // have a single flat list that applies to every day.
            const perDay = version.scheduleMode === "PER_DAY";
            const groups: { day: string | null; periods: PeriodSlot[] }[] = perDay
              ? ALL_WEEKDAYS.map((day) => ({ day, periods: version.periods.filter((p) => p.dayOfWeek === day) })).filter((g) => g.periods.length > 0)
              : [{ day: null, periods: version.periods }];

            return (
              <Card key={version.id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-bold text-navy-900">
                    {formatMonthYear(version.effectiveYear, version.effectiveMonth)}
                    {version.label ? <span className="ml-2 font-normal text-muted">· {version.label}</span> : null}
                  </p>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        perDay ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-muted"
                      }`}
                    >
                      {perDay ? "Different periods per day" : "Same periods every day"}
                    </span>
                    <Badge tone="neutral">Superseded</Badge>
                  </div>
                </div>
                {groups.map((group) => (
                  <div key={group.day ?? "all"}>
                    {group.day && <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">{group.day}</p>}
                    {renderPeriods(group.periods)}
                  </div>
                ))}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
