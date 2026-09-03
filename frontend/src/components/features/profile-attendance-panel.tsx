"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { useStudentAttendanceSummary, useTeacherAttendanceSummary } from "@/lib/api/attendance";

const WEEKDAY_HEADERS = ["M", "T", "W", "T", "F", "S", "S"];

function toneForPercent(percent: number) {
  if (percent >= 95) return "bg-good-bg text-good";
  if (percent >= 85) return "bg-info-bg text-info";
  return "bg-warning-bg text-warning";
}

function currentAcademicYearLabel() {
  const now = new Date();
  const startYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear}-${startYear + 1}`;
}

export function ProfileAttendancePanel({
  entityId,
  entityType,
  showActivityLog = true,
}: {
  entityId: string;
  entityType: "student" | "teacher";
  showActivityLog?: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  // 0 = the current month (the strip's last/rightmost tile), up to 5 = its
  // oldest tile — which month's day-by-day grid the "Detailed Activity"
  // section below is currently showing. Reset whenever the profile being
  // viewed changes, so switching students/teachers never keeps a stale
  // older-month selection from the previous profile.
  const [monthsAgo, setMonthsAgo] = useState(0);
  // Adjust-during-render, not a useEffect — resetting via an effect would
  // flash the previous profile's selected month for one frame before the
  // effect ran; this applies the reset in the same render that notices
  // entityId changed. See https://react.dev/learn/you-might-not-need-an-effect.
  const [lastEntityId, setLastEntityId] = useState(entityId);
  if (entityId !== lastEntityId) {
    setLastEntityId(entityId);
    setMonthsAgo(0);
  }
  const studentQuery = useStudentAttendanceSummary(entityType === "student" ? entityId : "", monthsAgo);
  const teacherQuery = useTeacherAttendanceSummary(entityType === "teacher" ? entityId : "", monthsAgo);
  const { data, isLoading } = entityType === "student" ? studentQuery : teacherQuery;

  const monthlySummary = data?.monthlySummary ?? [];
  const monthLabel = data?.monthLabel ?? "";
  const days = data?.days ?? [];
  // "Today" only means anything when the detail grid is actually showing
  // the current month — ringing e.g. day 3 on every past month viewed
  // would be misleading.
  const today = monthsAgo === 0 ? new Date().getDate() : -1;
  const leadingBlanks = days[0]?.weekday ?? 0;
  const cells = [...Array(leadingBlanks).fill(null), ...days];

  return (
    <div className="mt-5 space-y-5">
      <Card className="p-5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-between"
        >
          <span className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-white">
              <Icon name="clock" size={16} />
            </span>
            <span className="text-left">
              <span className="block text-base font-bold text-navy-900">Academic Year {currentAcademicYearLabel()}</span>
              <span className="block text-xs text-muted">Current Term</span>
            </span>
          </span>
          <Icon name={expanded ? "chevron-up" : "chevron-down"} size={18} className="text-slate-400" />
        </button>
      </Card>

      {isLoading && <p className="text-sm text-muted">Loading attendance...</p>}

      {expanded && !isLoading && (
        <>
          <div>
            <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
              <Icon name="calendar-check" size={14} />
              Monthly Attendance Overview
            </p>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {monthlySummary.map((entry, index) => {
                // Tiles run oldest -> newest left to right, but monthsAgo
                // counts backward from the current month (0), so the tile
                // at `index` corresponds to monthsAgo = (length - 1 - index).
                const tileMonthsAgo = monthlySummary.length - 1 - index;
                const isSelected = tileMonthsAgo === monthsAgo;
                return (
                  <button
                    key={`${entry.label}-${index}`}
                    type="button"
                    onClick={() => setMonthsAgo(tileMonthsAgo)}
                    className={`rounded-lg border p-3 text-center transition-colors hover:border-brand-300 hover:bg-brand-50/50 ${
                      isSelected ? "border-brand-500" : "border-border"
                    }`}
                  >
                    <p className={`text-sm font-bold ${isSelected ? "text-brand-600" : "text-navy-900"}`}>{entry.label}</p>
                    <span className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${toneForPercent(entry.percent)}`}>
                      {entry.percent}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-3 flex items-center gap-2 text-base font-bold text-navy-900">
              <Icon name="bar-chart" size={16} />
              {monthLabel} Detailed Activity
            </p>
            <div className={`grid gap-5 ${showActivityLog ? "lg:grid-cols-[1.4fr_1fr]" : ""}`}>
              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-navy-900">Attendance</p>
                  <p className="flex items-center gap-3 text-xs text-muted">
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-good" /> Present</span>
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-critical" /> Absent</span>
                  </p>
                </div>
                <div className="mt-4 grid grid-cols-7 gap-2 text-center text-xs font-semibold text-muted">
                  {WEEKDAY_HEADERS.map((d, i) => (
                    <span key={`${d}-${i}`}>{d}</span>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-7 gap-2">
                  {cells.map((cell, index) => {
                    if (!cell) return <span key={`blank-${index}`} />;
                    return (
                      <div
                        key={cell.day}
                        className={`flex h-12 flex-col items-center justify-center rounded-lg border text-xs font-semibold ${
                          cell.status === "present"
                            ? "border-good/30 bg-good-bg text-good"
                            : cell.status === "absent"
                              ? "border-critical/30 bg-critical-bg text-critical"
                              : "border-border text-slate-400"
                        } ${cell.day === today ? "ring-2 ring-brand-500" : ""}`}
                      >
                        <span>{cell.day}</span>
                        {cell.status !== "none" && <span>{cell.status === "present" ? "P" : "A"}</span>}
                      </div>
                    );
                  })}
                </div>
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
