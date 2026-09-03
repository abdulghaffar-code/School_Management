"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Toggle } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useWorkingDays } from "@/lib/api/timetable";
import {
  buildPeriodSequence,
  getCurrentMonthYear,
  getMonthYearOptions,
  minutesToTime12,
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
  const [scheduleMode, setScheduleMode] = useState<"uniform" | "perDay">("uniform");
  const [uniformParams, setUniformParams] = useState<DayParams>(DEFAULT_DAY_PARAMS);
  const [perDayParams, setPerDayParams] = useState<Record<string, DayParams>>({});
  const [activeTab, setActiveTab] = useState<string>(workingDays[0] ?? "Monday");
  const [monthYear, setMonthYear] = useState(getCurrentMonthYear());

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
        <Field label="Starts From" hint="This schedule applies from this month onward." className="sm:max-w-xs">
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
