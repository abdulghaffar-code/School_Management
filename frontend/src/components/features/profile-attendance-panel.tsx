"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { useStudentAttendanceSummary, useTeacherAttendanceSummary, type AttendanceYearBlock } from "@/lib/api/attendance";

const WEEKDAY_HEADERS = ["M", "T", "W", "T", "F", "S", "S"];

function toneForPercent(percent: number) {
  if (percent >= 95) return "bg-good-bg text-good";
  if (percent >= 85) return "bg-info-bg text-info";
  if (percent > 0) return "bg-warning-bg text-warning";
  return "bg-slate-100 text-slate-500";
}

function currentAcademicYearLabel() {
  const now = new Date();
  const startYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear}-${startYear + 1}`;
}

/** One month tile in the overview grid — label, year tag for older
 * months, present-days-out-of-marked-days, and the attendance percentage. */
function MonthTile({
  label,
  month,
  year,
  percent,
  presentDays,
  totalDays,
  selected,
  onClick,
}: {
  label: string;
  month: number;
  year: number;
  percent: number;
  presentDays?: number;
  totalDays?: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition-all hover:border-brand-300 hover:shadow-sm ${
        selected ? "border-brand-500 bg-brand-50/60 ring-1 ring-brand-500" : "border-border bg-white"
      }`}
    >
      <span className={`text-sm font-bold ${selected ? "text-brand-600" : "text-navy-900"}`}>
        {label}
        <span className="ml-1 text-[10px] font-medium text-muted">{String(year).slice(2)}</span>
      </span>
      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${toneForPercent(percent)}`}>{percent}%</span>
      {totalDays ? (
        <span className="text-[10px] font-semibold text-muted">
          {presentDays}/{totalDays} days
        </span>
      ) : (
        <span className="text-[10px] font-medium text-slate-400">No data</span>
      )}
      <span className="sr-only">{`${label} ${month} ${year}`}</span>
    </button>
  );
}

/** The profile Attendance tab — a year selector over the complete
 * attendance history, a month-tile overview for the selected year, and a
 * refined day-by-day calendar with summary stats for the chosen month.
 * Works for both student and teacher profiles. */
export function ProfileAttendancePanel({
  entityId,
  entityType,
  showActivityLog = false,
}: {
  entityId: string;
  entityType: "student" | "teacher";
  showActivityLog?: boolean;
}) {
  // 0 = the current month, counting back — which month's day-by-day grid
  // the detail calendar below is showing.
  const [monthsAgo, setMonthsAgo] = useState(0);
  // undefined = recent view (current year's months only); a year value =
  // full-history view focused on that year, driven by the all=true fetch.
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined);

  const studentQuery = useStudentAttendanceSummary(entityType === "student" ? entityId : "", monthsAgo, selectedYear !== undefined);
  const teacherQuery = useTeacherAttendanceSummary(entityType === "teacher" ? entityId : "", monthsAgo, selectedYear !== undefined);
  const { data, isLoading } = entityType === "student" ? studentQuery : teacherQuery;

  // Reset whenever the profile being viewed changes, so switching
  // students/teachers never keeps a stale month/year selection.
  const [lastEntityId, setLastEntityId] = useState(entityId);
  if (entityId !== lastEntityId) {
    setLastEntityId(entityId);
    setMonthsAgo(0);
    setSelectedYear(undefined);
  }

  const monthlySummary = data?.monthlySummary ?? [];
  const years: AttendanceYearBlock[] = data?.years ?? [];
  const monthLabel = data?.monthLabel ?? "";
  const days = data?.days ?? [];
  // "Today" only means anything when the detail grid is actually showing
  // the current month — ringing e.g. day 3 on every past month viewed
  // would be misleading.
  const today = monthsAgo === 0 ? new Date().getDate() : -1;
  const leadingBlanks = days[0]?.weekday ?? 0;
  const cells = [...Array(leadingBlanks).fill(null), ...days];

  const presentDays = days.filter((d) => d.status === "present").length;
  const absentDays = days.filter((d) => d.status === "absent").length;
  const markedDays = presentDays + absentDays;
  const monthPercent = markedDays > 0 ? Math.round((presentDays / markedDays) * 100) : null;

  // The visible month tiles: either the selected year's months (full
  // history) or the default recent strip (the API's monthlySummary).
  const visibleTiles: { label: string; month: number; year: number; percent: number; presentDays?: number; totalDays?: number; monthsAgo: number }[] =
    selectedYear
      ? (years.find((y) => y.year === selectedYear)?.months ?? []).map((m) => ({
          label: m.label,
          month: m.month,
          year: m.year,
          percent: m.percent,
          presentDays: m.presentDays,
          totalDays: m.totalDays,
          // Reconstruct the monthsAgo offset so clicking a tile loads its
          // calendar: distance back from the current month.
          monthsAgo: (new Date().getFullYear() - m.year) * 12 + (new Date().getMonth() + 1 - m.month),
        }))
      : monthlySummary.map((entry, index) => ({
          label: entry.label,
          month: 0,
          year: new Date().getFullYear(),
          percent: entry.percent,
          presentDays: entry.presentDays,
          totalDays: entry.totalDays,
          monthsAgo: monthlySummary.length - 1 - index,
        }));

  // Year rollup — how many days present/absent across the whole selected
  // year (from the full-history fetch), answering "year me kitne din aya".
  const yearMonths = selectedYear ? (years.find((y) => y.year === selectedYear)?.months ?? []) : [];
  const yearPresent = yearMonths.reduce((sum, m) => sum + (m.presentDays ?? 0), 0);
  const yearTotal = yearMonths.reduce((sum, m) => sum + (m.totalDays ?? 0), 0);
  // The recent (non-year) view's rollup comes from the summary strip.
  const recentPresent = monthlySummary.reduce((sum, m) => sum + (m.presentDays ?? 0), 0);
  const recentTotal = monthlySummary.reduce((sum, m) => sum + (m.totalDays ?? 0), 0);

  return (
    <div className="mt-5 space-y-5">
      {/* Year selector + context header */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-white">
              <Icon name="calendar-check" size={18} />
            </span>
            <div>
              <p className="text-base font-bold text-navy-900">Attendance History</p>
              <p className="text-xs text-muted">
                Academic year {currentAcademicYearLabel()} · every month on record, pick any to inspect
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Recent = the current year's rolling strip (the default). */}
            <Button variant={selectedYear === undefined ? "primary" : "outline"} size="sm" onClick={() => setSelectedYear(undefined)}>
              Recent
            </Button>
            {(years.length > 0 ? years.map((y) => y.year) : [new Date().getFullYear()]).map((year) => (
              <Button key={year} variant={selectedYear === year ? "primary" : "outline"} size="sm" onClick={() => setSelectedYear(year)}>
                {year}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {isLoading && (
        <Card className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
          <Icon name="loader" size={16} className="animate-spin" />
          Loading attendance history...
        </Card>
      )}

      {!isLoading && (
        <>
          {/* Month overview tiles for the selected scope */}
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {visibleTiles.map((tile) => (
              <MonthTile
                key={`${tile.label}-${tile.year}-${tile.monthsAgo}`}
                label={tile.label}
                month={tile.month}
                year={tile.year}
                percent={tile.percent}
                presentDays={tile.presentDays}
                totalDays={tile.totalDays}
                selected={tile.monthsAgo === monthsAgo}
                onClick={() => setMonthsAgo(tile.monthsAgo)}
              />
            ))}
          </div>

          {/* Year-at-a-glance rollup — "is saal kitne din aya" ka jawab.
           * Recent view rolls up the 6-month strip instead. */}
          {(() => {
            const present = selectedYear ? yearPresent : recentPresent;
            const total = selectedYear ? yearTotal : recentTotal;
            const rate = total > 0 ? Math.round((present / total) * 100) : null;
            if (total === 0) return null;
            return (
              <Card className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-navy-900">{selectedYear ? `${selectedYear} Summary` : "Last 6 Months Summary"}</p>
                    <p className="text-xs text-muted">Every marked day across the period, rolled up.</p>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-center">
                      <p className="text-xs font-semibold text-good">Present Days</p>
                      <p className="text-2xl font-extrabold text-good">{present}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-xs font-semibold text-critical">Absent Days</p>
                      <p className="text-2xl font-extrabold text-critical">{total - present}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-xs font-semibold text-muted">Rate</p>
                      <p className={`text-2xl font-extrabold ${toneForPercent(rate ?? 0).split(" ")[1]}`}>{rate}%</p>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })()}

          {/* Detail calendar + month stats */}
          <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-base font-bold text-navy-900">{monthLabel}</p>
                <p className="flex items-center gap-4 text-xs font-medium text-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-good" /> Present
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-critical" /> Absent
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Not marked
                  </span>
                </p>
              </div>

              <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold uppercase tracking-wide text-muted">
                {WEEKDAY_HEADERS.map((d, i) => (
                  <span key={`${d}-${i}`}>{d}</span>
                ))}
              </div>
              <div className="mt-1.5 grid grid-cols-7 gap-1.5">
                {cells.map((cell, index) => {
                  if (!cell) return <span key={`blank-${index}`} />;
                  const isToday = cell.day === today;
                  return (
                    <div
                      key={cell.day}
                      className={`relative flex h-11 flex-col items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
                        cell.status === "present"
                          ? "border-good/30 bg-good-bg text-good"
                          : cell.status === "absent"
                            ? "border-critical/30 bg-critical-bg text-critical"
                            : "border-border text-slate-400"
                      } ${isToday ? "ring-2 ring-brand-500 ring-offset-1" : ""}`}
                    >
                      <span>{cell.day}</span>
                      {cell.status !== "none" && <span className="text-[10px] font-bold">{cell.status === "present" ? "P" : "A"}</span>}
                      {isToday && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-brand-500" />}
                    </div>
                  );
                })}
              </div>
            </Card>

            <div className="space-y-4">
              <Card className="p-5">
                <p className="text-sm font-bold text-navy-900">{monthLabel} Summary</p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-good-bg px-4 py-3">
                    <p className="text-xs font-semibold text-good">Present</p>
                    <p className="mt-0.5 text-2xl font-extrabold text-good">{presentDays}</p>
                  </div>
                  <div className="rounded-xl bg-critical-bg px-4 py-3">
                    <p className="text-xs font-semibold text-critical">Absent</p>
                    <p className="mt-0.5 text-2xl font-extrabold text-critical">{absentDays}</p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-xl border border-border px-4 py-3">
                  <span className="text-sm font-semibold text-navy-900">Attendance Rate</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${monthPercent === null ? "bg-slate-100 text-slate-500" : toneForPercent(monthPercent)}`}>
                    {monthPercent === null ? "No records" : `${monthPercent}%`}
                  </span>
                </div>
                <p className="mt-3 text-xs text-muted">
                  {markedDays} of {days.length} days marked this month.
                </p>
              </Card>

              {showActivityLog && (
                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-navy-900">Activity Log</p>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-navy-900">Today</span>
                  </div>
                  <p className="mt-4 text-sm text-muted">
                    See the Dashboard&apos;s Recent Activity panel for this campus&apos;s live activity feed.
                  </p>
                </Card>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
