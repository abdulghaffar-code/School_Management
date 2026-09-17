"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import {
  useStudentAttendanceSummary,
  useTeacherAttendanceSummary,
  useAttendanceRange,
  type AttendanceYearBlock,
  type AttendanceRangeSummary,
} from "@/lib/api/attendance";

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

/** Consistent section header for the panel's three parts (month details,
 * year-wise, custom range) — icon chip, title, optional subtitle, and
 * optional right-side controls. */
function SectionHeader({ icon, title, subtitle, right }: { icon: Parameters<typeof Icon>[0]["name"]; title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-3 first:mt-0">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-white">
          <Icon name={icon} size={15} />
        </span>
        <div>
          <p className="text-sm font-bold text-navy-900">{title}</p>
          {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );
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

/** The profile Attendance tab, in three separate sections:
 * 1. Month Details — click any recent month to see exactly that month's
 *    day-by-day calendar and its own present/absent/rate stats.
 * 2. Year-wise — pick a year for its month tiles and a whole-year rollup
 *    (how many days present/absent across the year).
 * 3. Custom Range — define any from–to window and get the exact day
 *    counts and a day-by-day list for it.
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
  // the Month Details section is showing.
  const [monthsAgo, setMonthsAgo] = useState(0);
  // Which year the Year-wise section is rolled up to (undefined = nothing
  // picked yet — the fetch only widens to full history once a year is
  // chosen, keeping the default view cheap).
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined);

  const studentQuery = useStudentAttendanceSummary(entityType === "student" ? entityId : "", monthsAgo, selectedYear !== undefined);
  const teacherQuery = useTeacherAttendanceSummary(entityType === "teacher" ? entityId : "", monthsAgo, selectedYear !== undefined);
  const { data, isLoading } = entityType === "student" ? studentQuery : teacherQuery;

  // Custom range search — the inputs hold the draft; the fetch only runs
  // once "Show Details" commits a range, so typing never triggers queries.
  const [rangeDraft, setRangeDraft] = useState({ from: "", to: "" });
  const [committedRange, setCommittedRange] = useState<{ from: string; to: string } | null>(null);
  const rangeQuery = useAttendanceRange(entityType, entityId, committedRange);
  const rangeResult: AttendanceRangeSummary | undefined = rangeQuery.data;
  const rangeInvalid = !rangeDraft.from || !rangeDraft.to || rangeDraft.from > rangeDraft.to;

  // Reset whenever the profile being viewed changes, so switching
  // students/teachers never keeps a stale month/year/range selection.
  const [lastEntityId, setLastEntityId] = useState(entityId);
  if (entityId !== lastEntityId) {
    setLastEntityId(entityId);
    setMonthsAgo(0);
    setSelectedYear(undefined);
    setRangeDraft({ from: "", to: "" });
    setCommittedRange(null);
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

  // Recent-strip tiles (always the last 6 months — the Month Details
  // section is month-scoped only; year rollups live in their own section).
  const visibleTiles = monthlySummary.map((entry, index) => ({
    label: entry.label,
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

  const rangeStatuses: Record<string, string> = { present: "Present", absent: "Absent", late: "Late", leave: "Leave" };

  return (
    <div className="mt-5 space-y-4">
      {isLoading && (
        <Card className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
          <Icon name="loader" size={16} className="animate-spin" />
          Loading attendance history...
        </Card>
      )}

      {!isLoading && (
        <>
          {/* ------------------------------------------------ Section 1: Month Details */}
          <section>
            <SectionHeader
              icon="calendar"
              title="Month Details"
              subtitle="Kisi bhi month pe click karo — usi month ki poori detail."
              right={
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
              }
            />
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {visibleTiles.map((tile) => (
                <MonthTile
                  key={`${tile.label}-${tile.monthsAgo}`}
                  label={tile.label}
                  month={0}
                  year={new Date().getFullYear()}
                  percent={tile.percent}
                  presentDays={tile.presentDays}
                  totalDays={tile.totalDays}
                  selected={tile.monthsAgo === monthsAgo}
                  onClick={() => setMonthsAgo(tile.monthsAgo)}
                />
              ))}
            </div>

            <div className="mt-4 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
              <Card className="p-5">
                <p className="text-base font-bold text-navy-900">{monthLabel}</p>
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

              <Card className="h-fit p-5">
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
            </div>
          </section>

          {/* ------------------------------------------------ Section 2: Year-wise */}
          <section>
            <SectionHeader
              icon="calendar-check"
              title="Year-wise Attendance"
              subtitle={`Academic year ${currentAcademicYearLabel()} · poore saal ka rollup.`}
              right={
                <div className="flex flex-wrap items-center gap-2">
                  {(years.length > 0 ? years.map((y) => y.year) : [new Date().getFullYear()]).map((year) => (
                    <Button key={year} variant={selectedYear === year ? "primary" : "outline"} size="sm" onClick={() => setSelectedYear(year)}>
                      {year}
                    </Button>
                  ))}
                </div>
              }
            />
            {selectedYear === undefined ? (
              <Card className="p-5 text-sm text-muted">Saal ka button dabao — us saal ke har month ke din aur poora rollup nazar aayega.</Card>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                  {yearMonths.map((m) => (
                    <MonthTile
                      key={`${m.label}-${m.year}`}
                      label={m.label}
                      month={m.month}
                      year={m.year}
                      percent={m.percent}
                      presentDays={m.presentDays}
                      totalDays={m.totalDays}
                      selected={false}
                      onClick={() => {
                        // Jump to this month's detail in the Month Details
                        // section above when it's within the recent strip;
                        // otherwise just switch the year's tiles.
                        const offset = (new Date().getFullYear() - m.year) * 12 + (new Date().getMonth() + 1 - m.month);
                        if (offset >= 0 && offset < monthlySummary.length) setMonthsAgo(offset);
                      }}
                    />
                  ))}
                </div>
                {yearTotal > 0 && (
                  <Card className="mt-4 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-navy-900">{selectedYear} Summary</p>
                        <p className="text-xs text-muted">Poore saal ke marked din, ek saath.</p>
                      </div>
                      <div className="flex items-center gap-6">
                        <div className="text-center">
                          <p className="text-xs font-semibold text-good">Present Days</p>
                          <p className="text-2xl font-extrabold text-good">{yearPresent}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xs font-semibold text-critical">Absent Days</p>
                          <p className="text-2xl font-extrabold text-critical">{yearTotal - yearPresent}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xs font-semibold text-muted">Rate</p>
                          <p className={`text-2xl font-extrabold ${toneForPercent(Math.round((yearPresent / yearTotal) * 100)).split(" ")[1]}`}>
                            {Math.round((yearPresent / yearTotal) * 100)}%
                          </p>
                        </div>
                      </div>
                    </div>
                  </Card>
                )}
              </>
            )}
          </section>

          {/* ------------------------------------------------ Section 3: Custom Range */}
          <section>
            <SectionHeader icon="filter" title="Custom Range" subtitle="Kab se kab tak — apni marzi ka window, exact day counts." />
            <Card className="p-5">
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">From</span>
                  <input
                    type="date"
                    value={rangeDraft.from}
                    max={rangeDraft.to || undefined}
                    onChange={(e) => setRangeDraft((prev) => ({ ...prev, from: e.target.value }))}
                    className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy-900 focus:border-brand-500 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">To</span>
                  <input
                    type="date"
                    value={rangeDraft.to}
                    min={rangeDraft.from || undefined}
                    onChange={(e) => setRangeDraft((prev) => ({ ...prev, to: e.target.value }))}
                    className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy-900 focus:border-brand-500 focus:outline-none"
                  />
                </label>
                <Button disabled={rangeInvalid} onClick={() => setCommittedRange({ ...rangeDraft })}>
                  <Icon name="search" size={15} />
                  Show Details
                </Button>
                {committedRange && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setCommittedRange(null);
                      setRangeDraft({ from: "", to: "" });
                    }}
                  >
                    Clear
                  </Button>
                )}
              </div>

              {rangeQuery.isFetching && (
                <p className="mt-4 flex items-center gap-2 text-sm text-muted">
                  <Icon name="loader" size={14} className="animate-spin" /> Loading range details...
                </p>
              )}

              {!rangeQuery.isFetching && rangeResult && (
                <div className="mt-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-good-bg px-4 py-3">
                      <p className="text-xs font-semibold text-good">Present Days</p>
                      <p className="mt-0.5 text-2xl font-extrabold text-good">{rangeResult.presentDays}</p>
                    </div>
                    <div className="rounded-xl bg-critical-bg px-4 py-3">
                      <p className="text-xs font-semibold text-critical">Absent Days</p>
                      <p className="mt-0.5 text-2xl font-extrabold text-critical">{rangeResult.absentDays}</p>
                    </div>
                    <div className="rounded-xl bg-slate-100 px-4 py-3">
                      <p className="text-xs font-semibold text-slate-500">Marked Days</p>
                      <p className="mt-0.5 text-2xl font-extrabold text-navy-900">{rangeResult.markedDays}</p>
                    </div>
                    <div className="rounded-xl border border-border px-4 py-3">
                      <p className="text-xs font-semibold text-muted">Rate</p>
                      <p className="mt-0.5 text-2xl font-extrabold text-navy-900">{rangeResult.rate === null ? "—" : `${rangeResult.rate}%`}</p>
                    </div>
                  </div>

                  {rangeResult.days.length > 0 ? (
                    <div className="mt-4 max-h-64 overflow-y-auto rounded-lg border border-border">
                      <table className="w-full text-sm">
                        <tbody>
                          {rangeResult.days.map((day) => (
                            <tr key={day.date} className="border-b border-border last:border-0">
                              <td className="px-4 py-2 font-medium text-navy-900">{day.date}</td>
                              <td className="px-4 py-2 text-muted">{day.weekday}</td>
                              <td className="px-4 py-2 text-right">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                    day.status === "present" ? "bg-good-bg text-good" : day.status === "absent" ? "bg-critical-bg text-critical" : "bg-slate-100 text-slate-500"
                                  }`}
                                >
                                  {rangeStatuses[day.status] ?? day.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="mt-4 text-sm text-muted">Is range me koi record nahi mila.</p>
                  )}
                </div>
              )}
            </Card>
          </section>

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
        </>
      )}
    </div>
  );
}
