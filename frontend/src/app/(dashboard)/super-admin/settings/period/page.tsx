"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { MasterPeriodModal } from "@/components/features/master-period-modal";
import { AssignSlotPanel } from "@/components/features/assign-slot-panel";
import { useToast, Toast } from "@/components/ui/toast";
import {
  useClassSectionsTimetables,
  useCreatePeriodScheduleVersion,
  usePeriodScheduleVersions,
  useUpdateWorkingDays,
  useWorkingDays,
} from "@/lib/api/timetable";
import { useClassSections } from "@/lib/api/classSections";
import { useActiveCampusFilter } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import { ALL_WEEKDAYS, formatMonthYear, parseMonthYear, timeToMinutes } from "@/lib/period-schedule";
import { classLabel as formatClassLabel } from "@/lib/class-label";
import type { PeriodSlot, TimetableEntry } from "@/lib/types";

const WORKING_DAY_PRESETS = [
  { id: "5day", label: "5 Days (Monday to Friday)", days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] },
  { id: "6day", label: "6 Days (Monday to Saturday)", days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] },
  { id: "7day", label: "7 Days (Monday to Sunday)", days: ALL_WEEKDAYS },
];

export default function AcademicSchedulesPage() {
  // The assignment grid (and its class list) only ever shows the active
  // campus's classes — matching the campus shown in the Topbar switcher —
  // so a slot can't silently be assigned to another campus's class.
  const campusId = useActiveCampusFilter();
  const { data: workingDays = [], isLoading: workingDaysLoading } = useWorkingDays();
  const updateWorkingDays = useUpdateWorkingDays();
  const { data: versions = [], isLoading: versionsLoading } = usePeriodScheduleVersions();
  const createVersion = useCreatePeriodScheduleVersion();
  const { data: sections = [] } = useClassSections({ campusId });
  const timetableQueries = useClassSectionsTimetables(sections.map((s) => s.id));

  const [modalOpen, setModalOpen] = useState(false);
  const [activeEntry, setActiveEntry] = useState<TimetableEntry | null>(null);
  const [day, setDay] = useState<string | null>(null);
  // Which schedule-version cards have their assignments dropdown expanded.
  const [expandedVersionIds, setExpandedVersionIds] = useState<Set<string>>(new Set());
  const { toast, showToast, dismiss } = useToast();

  const toggleVersionExpanded = (versionId: string) => {
    setExpandedVersionIds((prev) => {
      const next = new Set(prev);
      if (next.has(versionId)) next.delete(versionId);
      else next.add(versionId);
      return next;
    });
  };

  // The most recently effective version drives the assignment grid — the
  // backend keeps every past version around for history, but there's
  // exactly one that applies "now" (the last one in ascending order).
  const activeVersion = versions[versions.length - 1];
  const selectedDay = day && workingDays.includes(day) ? day : (workingDays[0] ?? null);
  // A PER_DAY version's periods carry a dayOfWeek and only the selected
  // day's own periods are relevant here; a UNIFORM version's periods have
  // no dayOfWeek at all and apply as-is regardless of which day is picked.
  // Generic (rather than fixed to PeriodSlot) so it preserves whatever
  // extra fields the caller's own period objects carry (e.g. `id`).
  const periodsForDay = <T extends { dayOfWeek?: string | null }>(
    version: { scheduleMode: "UNIFORM" | "PER_DAY"; periods: T[] } | undefined,
  ): T[] => (!version ? [] : version.scheduleMode === "UNIFORM" ? version.periods : version.periods.filter((p) => p.dayOfWeek === selectedDay));
  const periods: PeriodSlot[] = periodsForDay(activeVersion);
  const teachingPeriods = periods.filter((p) => !p.isBreak);

  const applyWorkingDays = async (days: string[]) => {
    if (days.length === 0) return;
    const ordered = ALL_WEEKDAYS.filter((d) => days.includes(d));
    try {
      await updateWorkingDays.mutateAsync(ordered);
      showToast("Working days updated", `The school now operates ${ordered.length} day${ordered.length === 1 ? "" : "s"} a week.`);
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  const toggleDay = (targetDay: string) => {
    const next = workingDays.includes(targetDay)
      ? workingDays.filter((d) => d !== targetDay)
      : ALL_WEEKDAYS.filter((d) => workingDays.includes(d) || d === targetDay);
    applyWorkingDays(next);
  };

  const activePreset = WORKING_DAY_PRESETS.find(
    (preset) => preset.days.length === workingDays.length && preset.days.every((d) => workingDays.includes(d)),
  );

  return (
    <div>
      <SettingsTabs />
      <PageHeader title="Academic Schedules" description="Manage daily class routines and structural parameters." />

      <Card className="mb-5 p-5">
        <p className="text-sm font-bold text-navy-900">School Working Days</p>
        <p className="mt-1 text-sm text-muted">Choose which days of the week the school is open for classes.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {WORKING_DAY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyWorkingDays(preset.days)}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                activePreset?.id === preset.id
                  ? "border-brand-500 bg-brand-50 text-brand-700"
                  : "border-border text-navy-900 hover:bg-slate-50"
              }`}
            >
              {preset.label}
            </button>
          ))}
          <span
            className={`flex items-center rounded-lg border px-3 py-2 text-xs font-semibold ${
              activePreset ? "border-dashed border-border text-muted" : "border-brand-500 bg-brand-50 text-brand-700"
            }`}
          >
            Custom
          </span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {ALL_WEEKDAYS.map((d) => (
            <button
              key={d}
              type="button"
              disabled={workingDaysLoading}
              onClick={() => toggleDay(d)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                workingDays.includes(d)
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-border text-muted hover:border-brand-300"
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </Card>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Each period schedule below applies from its month onward, until the next one takes over.
        </p>
        <div className="flex items-center gap-3">
          {workingDays.length > 0 && (
            <label className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">Day</span>
              <Select value={selectedDay ?? ""} onChange={(e) => setDay(e.target.value)} className="min-w-[130px]">
                {workingDays.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <Button onClick={() => setModalOpen(true)}>
            <Icon name="settings" size={15} />
            Add New Period
          </Button>
        </div>
      </div>

      {versionsLoading ? (
        <p className="px-6 py-14 text-center text-sm text-muted">Loading period schedules...</p>
      ) : versions.length === 0 ? (
        <EmptyState
          icon="clock"
          title="No period schedules yet"
          description="Add a period schedule to define class timings for a month onward."
          action={
            <Button onClick={() => setModalOpen(true)}>
              <Icon name="plus" size={15} />
              Add New Period
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {versions.map((version) => {
            // Every class's assigned slots that belong to THIS version —
            // grouped per class, ordered by weekday then start time, so the
            // dropdown reads like a tidy weekly roster.
            const assignmentGroups = sections
              .map((section, sectionIndex) => ({
                section,
                slots: (timetableQueries[sectionIndex]?.data ?? []).filter((slot) => slot.versionId === version.id),
              }))
              .filter((group) => group.slots.length > 0)
              .map((group) => ({
                ...group,
                slots: [...group.slots].sort(
                  (a, b) => ALL_WEEKDAYS.indexOf(a.day) - ALL_WEEKDAYS.indexOf(b.day) || timeToMinutes(a.start) - timeToMinutes(b.start),
                ),
              }));
            const assignmentCount = assignmentGroups.reduce((sum, group) => sum + group.slots.length, 0);
            const isExpanded = expandedVersionIds.has(version.id);
            return (
            <Card key={version.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-bold text-navy-900">
                  {formatMonthYear(version.effectiveYear, version.effectiveMonth)}
                  {version.id === activeVersion?.id && (
                    <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">Active</span>
                  )}
                </p>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      version.scheduleMode === "PER_DAY" ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-muted"
                    }`}
                  >
                    {version.scheduleMode === "PER_DAY" ? `Different periods per day — showing ${selectedDay}` : "Same periods every day"}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleVersionExpanded(version.id)}
                    aria-expanded={isExpanded}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                  >
                    <Icon name="list-checks" size={12} className="text-muted" />
                    Assignments ({assignmentCount})
                    <Icon
                      name="chevron-down"
                      size={12}
                      className={`text-slate-400 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                    />
                  </button>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                {periodsForDay(version).map((period) => (
                  <div
                    key={period.id}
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
              {isExpanded && (
                <div className="mt-4 rounded-lg border border-border bg-slate-50/60 p-4">
                  {assignmentCount === 0 ? (
                    <p className="text-sm text-muted">No classes or teachers are assigned to this schedule yet.</p>
                  ) : (
                    <div className="space-y-4">
                      {assignmentGroups.map(({ section, slots }) => (
                        <div key={section.id}>
                          <p className="text-sm font-bold text-navy-900">
                            {section.grade}, Section {section.section}
                          </p>
                          <table className="mt-1.5 w-full text-left text-xs">
                            <thead>
                              <tr className="text-[11px] uppercase tracking-wide text-muted">
                                <th className="py-1 pr-4 font-semibold">Day</th>
                                <th className="py-1 pr-4 font-semibold">Period</th>
                                <th className="py-1 pr-4 font-semibold">Timing</th>
                                <th className="py-1 pr-4 font-semibold">Subject</th>
                                <th className="py-1 font-semibold">Teacher</th>
                              </tr>
                            </thead>
                            <tbody>
                              {slots.map((slot) => (
                                <tr key={slot.id} className="border-t border-border">
                                  <td className="py-1.5 pr-4 text-muted">{slot.day}</td>
                                  <td className="py-1.5 pr-4 font-semibold text-navy-900">{slot.periodLabel}</td>
                                  <td className="py-1.5 pr-4 text-muted">
                                    {slot.start} – {slot.end}
                                  </td>
                                  <td className="py-1.5 pr-4 text-navy-900">{slot.subject}</td>
                                  <td className="py-1.5 text-navy-900">{slot.teacherName}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
            );
          })}
        </div>
      )}

      {activeVersion && selectedDay && (
        <>
          <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-navy-900">
              Class Assignments for {formatMonthYear(activeVersion.effectiveYear, activeVersion.effectiveMonth)} onward — {selectedDay}
            </p>
          </div>

          <Card className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted">
                  <th className="px-4 py-3">Classes</th>
                  {periods.map((period) => (
                    <th key={period.label} className={period.isBreak ? "px-4 py-3 text-brand-600" : "px-4 py-3"}>
                      {period.label}
                      <span className="block font-normal normal-case text-muted">
                        {period.start} to {period.end}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sections.map((section, sectionIndex) => {
                  const classLabel = formatClassLabel(section.grade, section.section);
                  const classSlots = timetableQueries[sectionIndex]?.data ?? [];
                  const daySlots = classSlots.filter((s) => s.versionId === activeVersion.id && s.day === selectedDay);
                  let periodNumber = 0;

                  return (
                    <tr key={section.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-4 text-base font-bold text-navy-900">{classLabel}</td>
                      {periods.map((period) => {
                        if (period.isBreak) {
                          return (
                            <td key={period.label} className="px-4 py-4">
                              <div className="flex h-16 items-center justify-center rounded-lg bg-slate-50 text-slate-300">
                                <Icon name="clock" size={16} />
                              </div>
                            </td>
                          );
                        }
                        periodNumber += 1;
                        const periodIdx = periodNumber - 1;
                        const slot = daySlots.find((s) => s.periodLabel === period.label);

                        return (
                          <td key={period.label} className="px-4 py-4">
                            <button
                              type="button"
                              onClick={() =>
                                setActiveEntry({
                                  classLabel,
                                  classSectionId: section.id,
                                  periodIndex: periodIdx,
                                  periodSlotDefId: (period as PeriodSlot & { id: string }).id,
                                  versionId: activeVersion.id,
                                  dayOfWeek: selectedDay,
                                  slotId: slot?.id,
                                  subject: slot?.subject ?? "",
                                  subjectId: slot?.subjectId,
                                  teacher: slot?.teacherName ?? "",
                                  teacherId: slot?.teacherId,
                                  unassigned: !slot,
                                })
                              }
                              className={`relative flex h-16 w-full flex-col items-start justify-center rounded-lg border px-3 text-left text-xs ${
                                slot
                                  ? "border-border bg-white text-navy-900 hover:border-brand-300"
                                  : "border-dashed border-border text-muted hover:border-brand-300"
                              }`}
                            >
                              {slot ? (
                                <>
                                  <span className="font-semibold">{slot.subject}</span>
                                  <span className="flex items-center gap-1 text-muted">
                                    <Icon name="user-check" size={11} />
                                    {slot.teacherName}
                                  </span>
                                </>
                              ) : (
                                <span className="flex items-center gap-1 font-medium">
                                  <Icon name="plus" size={12} />
                                  Unassigned
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          <p className="mt-3 text-xs text-muted">
            {teachingPeriods.length} teaching periods per day. Select any slot to assign a subject and teacher.
          </p>
        </>
      )}

      <MasterPeriodModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={async (block) => {
          const { year, month } = parseMonthYear(block.monthYear);
          try {
            await createVersion.mutateAsync({
              effectiveYear: year,
              effectiveMonth: month,
              periods: block.periods.map((p) => ({ label: p.label, startTime: p.start, endTime: p.end, isBreak: p.isBreak, dayOfWeek: p.dayOfWeek ?? undefined })),
            });
            showToast("Schedule added", `Period schedule for ${block.monthYear} has been generated.`);
          } catch (err) {
            showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
          }
        }}
      />
      <AssignSlotPanel
        open={!!activeEntry}
        onClose={() => setActiveEntry(null)}
        entry={activeEntry}
        onSaved={(action) =>
          action === "assigned"
            ? showToast("Slot assigned", "Subject and teacher successfully assigned to this period.")
            : showToast("Slot unassigned", "This period is now open for reassignment.")
        }
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
