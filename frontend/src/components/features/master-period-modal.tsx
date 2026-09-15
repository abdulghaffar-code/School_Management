"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Toggle } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useWorkingDays, usePeriodScheduleVersions } from "@/lib/api/timetable";
import {
  buildPeriodSequence,
  formatMonthYear,
  getCurrentMonthYear,
  getMonthYearOptions,
  inferDayFlow,
  minutesToTime12,
  nextMonthYearLabel,
  timeToMinutes,
} from "@/lib/period-schedule";
import type { PeriodSlot } from "@/lib/types";

const MONTH_YEAR_OPTIONS = getMonthYearOptions();

interface DayParams {
  totalPeriods: number;
  duration: number;
  startTime: string;
  includeBreak: boolean;
  breakAfterPeriod: number;
  breakDuration: number;
}

const DEFAULT_DAY_PARAMS: DayParams = {
  totalPeriods: 6,
  duration: 45,
  startTime: "08:00",
  includeBreak: true,
  breakAfterPeriod: 3,
  breakDuration: 30,
};

/** One day's worth of the Total Periods / Duration / Start Time / Break
 * fields — shared by both the uniform (single, implicit "every day") and
 * per-day (one call per tab) modes so the two don't drift apart. */
function DayParamFields({ params, onChange }: { params: DayParams; onChange: (next: DayParams) => void }) {
  const periodOptions = Array.from({ length: Math.max(params.totalPeriods, 1) }, (_, i) => i + 1);
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Total Periods">
        <Input
          type="number"
          min={1}
          value={params.totalPeriods}
          onChange={(e) => onChange({ ...params, totalPeriods: Number(e.target.value) || 1 })}
        />
        <p className="mt-1.5 text-xs text-muted">Number of academic blocks per day.</p>
      </Field>
      <Field label="Period Duration">
        <div className="relative">
          <Input type="number" value={params.duration} onChange={(e) => onChange({ ...params, duration: Number(e.target.value) || 0 })} />
          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted">mins</span>
        </div>
      </Field>
      <Field label="School Start Time">
        <Input icon="clock" type="time" value={params.startTime} onChange={(e) => onChange({ ...params, startTime: e.target.value })} />
      </Field>
      <Field label="Include a Break" className="sm:col-span-2">
        <Toggle checked={params.includeBreak} onChange={(v) => onChange({ ...params, includeBreak: v })} label="This schedule has a recess period" />
      </Field>
      {params.includeBreak && (
        <>
          <Field label="Break Placement">
            <Select value={String(params.breakAfterPeriod)} onChange={(e) => onChange({ ...params, breakAfterPeriod: Number(e.target.value) })}>
              {periodOptions.map((p) => (
                <option key={p} value={p}>
                  After Period {p}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Break Duration">
            <div className="relative">
              <Input type="number" value={params.breakDuration} onChange={(e) => onChange({ ...params, breakDuration: Number(e.target.value) || 0 })} />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted">mins</span>
            </div>
          </Field>
        </>
      )}
    </div>
  );
}

function SequencePreview({ blocks }: { blocks: PeriodSlot[] }) {
  const endMinutes = blocks.length > 0 ? timeToMinutes(blocks[blocks.length - 1].end) : 0;
  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
        {blocks.map((block, index) => (
          <div
            key={index}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border px-2 py-2.5 text-center text-xs ${
              block.isBreak ? "border-brand-200 bg-brand-50 text-brand-700" : "border-border text-navy-900"
            }`}
          >
            <p className="font-bold">{block.isBreak ? "Recess" : block.label}</p>
            <p>{block.start}</p>
            <p className="text-[10px] text-muted">{timeToMinutes(block.end) - timeToMinutes(block.start)}m</p>
          </div>
        ))}
      </div>
      {blocks.length > 0 && <p className="mt-2 text-right text-xs text-muted">End Time: {minutesToTime12(endMinutes)}</p>}
    </>
  );
}

/** One entry in the "base on a previous schedule" dropdown — the saved
 * version plus the flow its OWN days infer to (used to sanity-check the
 * per-day copy below). */
export interface PreviousScheduleOption {
  id: string;
  /** "September 2026" style label shown in the dropdown. */
  title: string;
  /** Optional label the admin gave the version. */
  label?: string | null;
  scheduleMode: "UNIFORM" | "PER_DAY";
  /** Periods grouped per day (UNIFORM versions hold one shared list). */
  periodsByDay: Record<string, PeriodSlot[]>;
  /** Days that actually have periods in this version. */
  days: string[];
}

export function MasterPeriodModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (block: { monthYear: string; periods: PeriodSlot[] }) => void;
}) {
  const { data: workingDays = [] } = useWorkingDays();
  // Every previously saved schedule is offered as a starting point, so the
  // admin can see "what flow the earlier periods had" and reuse it instead
  // of re-entering the whole structure from memory.
  const { data: previousVersions = [] } = usePeriodScheduleVersions();
  const [scheduleMode, setScheduleMode] = useState<"uniform" | "perDay">("uniform");
  const [uniformParams, setUniformParams] = useState<DayParams>(DEFAULT_DAY_PARAMS);
  const [perDayParams, setPerDayParams] = useState<Record<string, DayParams>>({});
  const [activeTab, setActiveTab] = useState<string>(workingDays[0] ?? "Monday");
  const [monthYear, setMonthYear] = useState(getCurrentMonthYear());
  /** id of the previous schedule the form is currently based on (or "" for
   * a from-scratch entry). Drives the read-only flow summary + the Day
   * selector beside the dropdown. */
  const [basedOnId, setBasedOnId] = useState("");
  const [basedOnDay, setBasedOnDay] = useState<string>("");

  const previousOptions: PreviousScheduleOption[] = useMemo(() => {
    return previousVersions
      .slice()
      .reverse()
      .map((v) => {
        const periodsByDay: Record<string, PeriodSlot[]> = {};
        for (const p of v.periods) {
          const key = v.scheduleMode === "PER_DAY" ? (p.dayOfWeek ?? "") : "every day";
          (periodsByDay[key] ??= []).push(p);
        }
        return {
          id: v.id,
          title: formatMonthYear(v.effectiveYear, v.effectiveMonth),
          label: v.label ?? null,
          scheduleMode: v.scheduleMode,
          periodsByDay,
          days: Object.keys(periodsByDay).filter((k) => periodsByDay[k].length > 0),
        };
      });
  }, [previousVersions]);

  const basedOn = previousOptions.find((o) => o.id === basedOnId) ?? null;

  /** Applies one day's inferred flow (or exact periods) from the selected
   * previous schedule onto the form. In uniform mode this fills the single
   * parameter set; in per-day mode it seeds ONLY the day chosen beside the
   * dropdown ("apply to all days" then spreads it, matching the modal's
   * existing per-day editing UX). */
  const applyPreviousFlow = () => {
    if (!basedOn) return;
    const day = scheduleMode === "perDay" ? basedOnDay || basedOn.days[0] : basedOn.days[0];
    const sourcePeriods = basedOn.periodsByDay[day] ?? [];
    const flow = inferDayFlow(sourcePeriods);
    if (!flow) return;
    if (scheduleMode === "uniform") {
      setUniformParams(flow);
    } else {
      setPerDayParams((prev) => ({ ...prev, [currentTab]: flow }));
      setActiveTab(currentTab);
    }
  };

  /** Fills EVERY form day from the selected previous schedule: per-day
   * versions copy each saved day's own flow; uniform versions copy the one
   * inferred flow onto all days. */
  const applyAllDaysFromPrevious = () => {
    if (!basedOn) return;
    if (scheduleMode === "uniform") {
      const flow = inferDayFlow(basedOn.periodsByDay["every day"] ?? []);
      if (flow) setUniformParams(flow);
      return;
    }
    const next: Record<string, DayParams> = {};
    for (const d of workingDays) {
      const saved = basedOn.periodsByDay[d] ?? basedOn.periodsByDay["every day"] ?? [];
      const flow = inferDayFlow(saved);
      if (flow) next[d] = flow;
    }
    if (Object.keys(next).length > 0) {
      setPerDayParams(next);
      setActiveTab(workingDays[0] ?? "Monday");
    }
  };

  // Picking a different previous schedule resets the day selector and
  // defaults "Starts From" to the very next month — the copied flow
  // naturally takes over from there. (In the change handler, not an
  // effect, so no cascading renders.)
  const handleBasedOnChange = (nextId: string) => {
    setBasedOnId(nextId);
    setBasedOnDay("");
    const source = previousVersions.find((v) => v.id === nextId);
    if (source) setMonthYear(nextMonthYearLabel(source.effectiveYear, source.effectiveMonth));
  };

  const currentTab = workingDays.includes(activeTab) ? activeTab : (workingDays[0] ?? "Monday");
  const activeTabParams = perDayParams[currentTab] ?? DEFAULT_DAY_PARAMS;
  const setActiveTabParams = (next: DayParams) => setPerDayParams((prev) => ({ ...prev, [currentTab]: next }));
  const applyToAllDays = () => {
    const next: Record<string, DayParams> = {};
    for (const d of workingDays) next[d] = activeTabParams;
    setPerDayParams(next);
  };

  const uniformBlocks = buildPeriodSequence({
    startTime: uniformParams.startTime,
    periodDuration: uniformParams.duration,
    totalPeriods: uniformParams.totalPeriods,
    breakAfterPeriod: uniformParams.breakAfterPeriod,
    breakDuration: uniformParams.breakDuration,
    includeBreak: uniformParams.includeBreak,
  });
  const activeTabBlocks = buildPeriodSequence({
    startTime: activeTabParams.startTime,
    periodDuration: activeTabParams.duration,
    totalPeriods: activeTabParams.totalPeriods,
    breakAfterPeriod: activeTabParams.breakAfterPeriod,
    breakDuration: activeTabParams.breakDuration,
    includeBreak: activeTabParams.includeBreak,
  });

  const handleSave = () => {
    if (scheduleMode === "uniform") {
      onSaved({ monthYear, periods: uniformBlocks });
    } else {
      const allPeriods: PeriodSlot[] = workingDays.flatMap((d) => {
        const params = perDayParams[d] ?? DEFAULT_DAY_PARAMS;
        return buildPeriodSequence({
          startTime: params.startTime,
          periodDuration: params.duration,
          totalPeriods: params.totalPeriods,
          breakAfterPeriod: params.breakAfterPeriod,
          breakDuration: params.breakDuration,
          includeBreak: params.includeBreak,
        }).map((block) => ({ ...block, dayOfWeek: d }));
      });
      onSaved({ monthYear, periods: allPeriods });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Configure Master Period Schedule"
      description="Define structural parameters for daily classes and breaks."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave}>
            <Icon name="save" size={15} />
            Save and Generate Schedule
          </Button>
        </>
      }
    >
      <Field label="Weekly Structure" className="mb-5">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setScheduleMode("uniform")}
            className={`rounded-lg border px-3.5 py-2 text-left text-xs font-semibold transition-colors ${
              scheduleMode === "uniform" ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border text-navy-900 hover:bg-slate-50"
            }`}
          >
            Same periods every day
          </button>
          <button
            type="button"
            onClick={() => setScheduleMode("perDay")}
            className={`rounded-lg border px-3.5 py-2 text-left text-xs font-semibold transition-colors ${
              scheduleMode === "perDay" ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border text-navy-900 hover:bg-slate-50"
            }`}
          >
            Different periods per day
          </button>
        </div>
      </Field>

      {previousOptions.length > 0 && (
        <Field
          label="Based on a Previous Schedule"
          className="mb-5"
          hint="Pick an earlier schedule to see what flow its periods had — then apply it below and adjust freely."
        >
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={basedOnId}
              onChange={(e) => handleBasedOnChange(e.target.value)}
              className="min-w-[220px] flex-1"
              aria-label="Previous period schedule to base this one on"
            >
              <option value="">Start from scratch</option>
              {previousOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.title}
                  {option.label ? ` — ${option.label}` : ""} ({option.scheduleMode === "PER_DAY" ? "per-day" : "same every day"})
                </option>
              ))}
            </Select>
            {basedOn && scheduleMode === "perDay" && basedOn.days.length > 0 && (
              <Select
                value={basedOnDay || basedOn.days[0]}
                onChange={(e) => setBasedOnDay(e.target.value)}
                className="min-w-[120px]"
                aria-label="Which saved day's flow to show"
              >
                {basedOn.days.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            )}
            {basedOn && (
              <Button variant="outline" size="sm" onClick={applyPreviousFlow} type="button">
                <Icon name="history" size={13} />
                Use this flow
              </Button>
            )}
            {basedOn && (
              <Button variant="outline" size="sm" onClick={applyAllDaysFromPrevious} type="button">
                <Icon name="calendar-check" size={13} />
                Apply to all days
              </Button>
            )}
          </div>

          {basedOn && (() => {
            const previewDay = scheduleMode === "perDay" ? basedOnDay || basedOn.days[0] : basedOn.days[0];
            const previewPeriods = basedOn.periodsByDay[previewDay] ?? [];
            if (previewPeriods.length === 0) return null;
            return (
              <div className="mt-3 rounded-lg border border-border bg-slate-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {basedOn.title}&rsquo;s flow — {scheduleMode === "perDay" ? previewDay : "every day"}
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                  {previewPeriods.map((p, i) => (
                    <div
                      key={i}
                      className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border bg-white px-2 py-2 text-center text-xs ${
                        p.isBreak ? "border-brand-200 text-brand-700" : "border-border text-navy-900"
                      }`}
                    >
                      <p className="font-bold">{p.isBreak ? "Recess" : p.label}</p>
                      <p>
                        {p.start}&ndash;{p.end}
                      </p>
                    </div>
                  ))}
                </div>
                {(() => {
                  const flow = inferDayFlow(previewPeriods);
                  if (!flow) return null;
                  return (
                    <p className="mt-2 text-xs text-muted">
                      {flow.totalPeriods} teaching periods &middot; {flow.duration} min each &middot; starts {minutesToTime12(timeToMinutes(flow.startTime))}
                      {flow.includeBreak ? ` · recess after P${flow.breakAfterPeriod} (${flow.breakDuration} min)` : " · no recess"}.
                      {scheduleMode === "perDay"
                        ? " 'Use this flow' fills the day you're editing; 'Apply to all days' fills every working day."
                        : " 'Use this flow' fills the parameters below."}
                    </p>
                  );
                })()}
              </div>
            );
          })()}
        </Field>
      )}

      {scheduleMode === "uniform" ? (
        <DayParamFields params={uniformParams} onChange={setUniformParams} />
      ) : (
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {workingDays.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setActiveTab(d)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    currentTab === d ? "border-brand-500 bg-brand-500 text-white" : "border-border text-muted hover:border-brand-300"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
            <button type="button" onClick={applyToAllDays} className="text-xs font-semibold text-brand-600 hover:text-brand-700">
              Apply {currentTab}&rsquo;s settings to all days
            </button>
          </div>
          <DayParamFields params={activeTabParams} onChange={setActiveTabParams} />
        </div>
      )}

      <div className="mt-4">
        <Field
          label="Starts From"
          hint={
            basedOn
              ? `Defaults to the month after ${basedOn.title}, when the copied flow takes over — change it if needed.`
              : "This schedule applies from this month onward."
          }
          className="sm:max-w-xs"
        >
          <Select value={monthYear} onChange={(e) => setMonthYear(e.target.value)}>
            {MONTH_YEAR_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="mt-6 border-t border-border pt-5">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-navy-900">
          <Icon name="eye" size={15} />
          {scheduleMode === "uniform" ? "Schedule Sequence Preview" : `${currentTab} Preview`}
        </p>
        <SequencePreview blocks={scheduleMode === "uniform" ? uniformBlocks : activeTabBlocks} />
      </div>
    </Modal>
  );
}
