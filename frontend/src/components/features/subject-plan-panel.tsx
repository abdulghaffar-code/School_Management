"use client";

import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { SUBJECT_ICON_TINTS } from "@/lib/subject-icons";
import {
  deleteSubjectPlan,
  listSubjectPlans,
  mergeSubjectList,
  saveSubjectPlan,
  type SubjectPlan,
} from "@/lib/subject-plans";
import type { GradeSubjectFeeConfig } from "@/lib/types";

/**
 * "Subject Plans" panel for the Subjects & Fee Setup page — the
 * plan-once, reuse-everywhere workflow:
 *
 *   1. SAVE — configure a class once (any existing way), pick it here,
 *      name the plan, save. The plan persists in localStorage, so it
 *      survives refreshes, logouts, and browser restarts.
 *   2. APPLY — pick a plan, tick any number of classes, apply once. Each
 *      class is PATCHed with its existing subjects merged with the plan
 *      (case-insensitive name match), so already-present subjects are
 *      skipped and never duplicated.
 *
 * Plans are a personal admin timesaver in localStorage rather than
 * backend data (see subject-plans.ts) — the apply action itself uses the
 * same updateGrade path as every other write on this page.
 */
export function SubjectPlanPanel({
  configs,
  onApplyPlan,
  busy,
}: {
  configs: GradeSubjectFeeConfig[];
  onApplyPlan: (targetGradeIds: string[], subjectNames: string[]) => Promise<void>;
  busy: boolean;
}) {
  const [plans, setPlans] = useState<SubjectPlan[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Save form
  const [saveGradeId, setSaveGradeId] = useState("");
  const [planName, setPlanName] = useState("");
  const [saveError, setSaveError] = useState("");

  // Apply form
  const [applyPlanId, setApplyPlanId] = useState("");
  const [targetGradeIds, setTargetGradeIds] = useState<string[]>([]);
  const [applyError, setApplyError] = useState("");
  const [appliedInfo, setAppliedInfo] = useState<{ subjects: number; classes: number } | null>(null);

  // Plans live in localStorage — load once after hydration.
  useEffect(() => {
    setPlans(listSubjectPlans());
    setHydrated(true);
  }, []);

  const saveSource = configs.find((c) => c.id === saveGradeId);
  const activePlan = plans.find((p) => p.id === applyPlanId);
  const targets = targetGradeIds;

  // Per-class preview of what the apply will actually add (used by the
  // button label and the per-class counts in the checklist).
  const planPreview = useMemo(() => {
    if (!activePlan) return new Map<string, number>();
    const map = new Map<string, number>();
    for (const config of configs) {
      const merged = mergeSubjectList(config.subjects.map((s) => s.name), activePlan.subjects);
      map.set(config.id, merged.length - config.subjects.length);
    }
    return map;
  }, [activePlan, configs]);

  const handleSavePlan = () => {
    setSaveError("");
    const name = planName.trim();
    if (!saveSource) {
      setSaveError("Pick the class to build the plan from.");
      return;
    }
    if (saveSource.subjects.length === 0) {
      setSaveError("That class has no subjects yet — add subjects first.");
      return;
    }
    if (!name) {
      setSaveError("Give the plan a name (e.g. \"Primary Classes Plan\").");
      return;
    }
    const plan = saveSubjectPlan(name, saveSource.subjects.map((s) => s.name));
    setPlans(listSubjectPlans());
    setPlanName("");
    setApplyPlanId(plan.id);
    setAppliedInfo(null);
  };

  const handleDeletePlan = (id: string) => {
    const remaining = deleteSubjectPlan(id);
    setPlans(remaining);
    if (applyPlanId === id) {
      setApplyPlanId("");
      setTargetGradeIds([]);
    }
    setAppliedInfo(null);
  };

  const handleApplyPlan = async () => {
    setApplyError("");
    setAppliedInfo(null);
    if (!activePlan) {
      setApplyError("Pick a plan to apply.");
      return;
    }
    if (targets.length === 0) {
      setApplyError("Select at least one class to apply the plan to.");
      return;
    }
    try {
      await onApplyPlan(targets, activePlan.subjects);
      setAppliedInfo({ subjects: activePlan.subjects.length, classes: targets.length });
    } catch {
      // onApplyPlan already surfaced the error as a toast.
    }
  };

  const toggleTarget = (id: string) => {
    setApplyError("");
    setAppliedInfo(null);
    setTargetGradeIds((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  };

  if (!hydrated) return null; // avoids SSR/localStorage mismatch

  return (
    <Card className="mb-6 p-5">
      <div className="flex items-center gap-2">
        <Icon name="clipboard" size={16} className="text-brand-600" />
        <p className="text-sm font-bold text-navy-900">Subject Plans</p>
        <p className="hidden text-xs text-muted sm:block">
          — make a plan once, then apply it to any class anytime. Plans stay saved in this browser.
        </p>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        {/* ── SAVE a plan ── */}
        <div className="rounded-lg border border-border p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">1. Make a plan (one time)</p>
          <div className="mt-3 space-y-3">
            <Field label="From class" hint="Pick a class whose subjects should become the plan.">
              <Select value={saveGradeId} onChange={(e) => { setSaveGradeId(e.target.value); setSaveError(""); }}>
                <option value="">Select class...</option>
                {configs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.grade} ({c.subjects.length} subjects)
                  </option>
                ))}
              </Select>
            </Field>
            {saveSource && saveSource.subjects.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {saveSource.subjects.map((s) => (
                  <span
                    key={s.id}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      SUBJECT_ICON_TINTS[s.icon] ?? "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {s.name}
                  </span>
                ))}
              </div>
            )}
            <Field label="Plan name" required>
              <Input
                placeholder='e.g. "Primary Classes Plan"'
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSavePlan();
                  }
                }}
              />
            </Field>
            <Button
              className="w-full"
              onClick={handleSavePlan}
              disabled={!saveSource || saveSource.subjects.length === 0}
            >
              <Icon name="save" size={14} />
              Save Plan
            </Button>
            {saveError && <p className="text-sm font-medium text-critical">{saveError}</p>}
          </div>
        </div>

        {/* ── APPLY a plan ── */}
        <div className="rounded-lg border border-border p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">2. Apply plan to classes (anytime)</p>
          <div className="mt-3 space-y-3">
            <Field label="Plan">
              <Select value={applyPlanId} onChange={(e) => { setApplyPlanId(e.target.value); setTargetGradeIds([]); setAppliedInfo(null); setApplyError(""); }}>
                <option value="">{plans.length === 0 ? "No plans saved yet..." : "Select plan..."}</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.subjects.length} subjects)
                  </option>
                ))}
              </Select>
            </Field>

            {activePlan && (
              <div className="flex flex-wrap gap-1.5">
                {activePlan.subjects.map((name, i) => (
                  <span key={`${name}-${i}`} className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                    {name}
                  </span>
                ))}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-navy-900">Apply to classes</p>
                {configs.length > 0 && (
                  <span className="flex gap-2 text-xs font-medium">
                    <button
                      type="button"
                      className="text-brand-600 hover:underline"
                      onClick={() => { setTargetGradeIds(configs.map((c) => c.id)); setAppliedInfo(null); }}
                    >
                      Select all
                    </button>
                    <button type="button" className="text-muted hover:underline" onClick={() => setTargetGradeIds([])}>
                      Clear
                    </button>
                  </span>
                )}
              </div>
              <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                {configs.map((c) => {
                  const checked = targets.includes(c.id);
                  const newCount = planPreview.get(c.id) ?? 0;
                  return (
                    <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1 text-sm text-navy-900 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTarget(c.id)}
                        className="h-4 w-4 shrink-0 rounded border-border accent-brand-600"
                      />
                      <span className="truncate">{c.grade}</span>
                      <span className="ml-auto shrink-0 text-xs text-muted">
                        {newCount > 0 ? `+${newCount} new` : "already complete"}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <Button
              className="w-full"
              onClick={handleApplyPlan}
              disabled={busy || !activePlan || targets.length === 0}
            >
              <Icon name="check" size={14} />
              {busy
                ? "Applying..."
                : `Apply plan to ${targets.length || ""} class${targets.length === 1 ? "" : "es"}`}
            </Button>
            {applyError && <p className="text-sm font-medium text-critical">{applyError}</p>}
            {appliedInfo && (
              <span className="flex items-center gap-1.5 text-sm font-medium text-brand-700">
                <Icon name="check-circle" size={16} />
                Plan applied — {appliedInfo.subjects} subject{appliedInfo.subjects === 1 ? "" : "s"} merged into {appliedInfo.classes} class{appliedInfo.classes === 1 ? "" : "es"} (missing ones added).
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Saved plans list */}
      {plans.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Saved plans</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {plans.map((p) => (
              <span
                key={p.id}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                  applyPlanId === p.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border bg-white text-navy-900"
                }`}
              >
                <button type="button" className="hover:underline" onClick={() => { setApplyPlanId(p.id); setTargetGradeIds([]); setAppliedInfo(null); }}>
                  {p.name} ({p.subjects.length})
                </button>
                <button
                  type="button"
                  aria-label={`Delete plan ${p.name}`}
                  className="text-slate-400 transition-colors hover:text-critical"
                  onClick={() => handleDeletePlan(p.id)}
                >
                  <Icon name="close" size={12} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
