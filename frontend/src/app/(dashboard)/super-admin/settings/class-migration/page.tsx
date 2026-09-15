"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast, Toast } from "@/components/ui/toast";
import { useCampuses } from "@/lib/api/campuses";
import { useClassSections } from "@/lib/api/classSections";
import { useGrades } from "@/lib/api/grades";
import { useStudentsForClassSections, useMigrateStudentsBatch, type MigrationGroup } from "@/lib/api/students";
import { useSession } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import type { ClassSection, GradeSubjectFeeConfig, Student } from "@/lib/types";

type TargetChoice = { type: "PROMOTE"; targetClassSectionId: string } | { type: "GRADUATE" } | { type: "SKIP" };

const SKIP_VALUE = "__skip__";
const GRADUATE_VALUE = "__graduate__";

/** Best-guess target for one class section: the same section letter in the
 * next grade up (by displayOrder), "graduate" if there's no next grade at
 * all, or left unresolved if no matching section letter exists next year —
 * the admin has to actively choose in that case rather than something
 * being silently applied. */
function suggestTarget(section: ClassSection, allSections: ClassSection[], grades: GradeSubjectFeeConfig[]): TargetChoice | undefined {
  const currentGrade = grades.find((g) => g.id === section.gradeId);
  if (!currentGrade) return undefined;
  const nextGrade = grades.filter((g) => g.displayOrder > currentGrade.displayOrder).sort((a, b) => a.displayOrder - b.displayOrder)[0];
  if (!nextGrade) return { type: "GRADUATE" };
  const match = allSections.find((s) => s.gradeId === nextGrade.id && s.campusId === section.campusId && s.section === section.section);
  return match ? { type: "PROMOTE", targetClassSectionId: match.id } : undefined;
}

function choiceToValue(choice: TargetChoice | undefined): string {
  if (!choice) return "";
  if (choice.type === "SKIP") return SKIP_VALUE;
  if (choice.type === "GRADUATE") return GRADUATE_VALUE;
  return choice.targetClassSectionId;
}

function valueToChoice(value: string): TargetChoice {
  if (value === SKIP_VALUE) return { type: "SKIP" };
  if (value === GRADUATE_VALUE) return { type: "GRADUATE" };
  return { type: "PROMOTE", targetClassSectionId: value };
}

function MigrationRow({
  section,
  allSections,
  choice,
  onChoiceChange,
  roster,
  rosterLoading,
  excluded,
  onToggleExclude,
  expanded,
  onToggleExpand,
}: {
  section: ClassSection;
  allSections: ClassSection[];
  choice: TargetChoice | undefined;
  onChoiceChange: (choice: TargetChoice) => void;
  roster: Student[];
  rosterLoading: boolean;
  excluded: Set<string>;
  onToggleExclude: (studentId: string) => void;
  expanded: boolean;
  onToggleExpand: () => void;
}) {
  const includedCount = roster.length - excluded.size;
  const isSkip = choice?.type === "SKIP";

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-4 py-3">
        <button type="button" onClick={onToggleExpand} disabled={isSkip} className="flex items-center gap-3 text-left disabled:cursor-default">
          <Icon name={expanded ? "chevron-up" : "chevron-down"} size={16} className={isSkip ? "text-slate-300" : "text-slate-400"} />
          <span>
            <span className="block text-sm font-bold text-navy-900">
              {section.grade}, Section {section.section}
            </span>
            <span className="block text-xs text-muted">{section.studentsEnrolled} students</span>
          </span>
        </button>

        <div className="flex items-center gap-3">
          {!isSkip && (
            <span className="text-xs text-muted">
              {rosterLoading ? "Loading…" : `${includedCount} of ${roster.length} included`}
            </span>
          )}
          {choice?.type === "GRADUATE" && (
            <Badge tone="info">
              <Icon name="cap" size={12} />
              Graduating
            </Badge>
          )}
          {!choice && <Badge tone="warning">Needs a target</Badge>}
          <Select value={choiceToValue(choice)} onChange={(e) => onChoiceChange(valueToChoice(e.target.value))} className="min-w-[220px]">
            <option value="" disabled>
              Select an outcome…
            </option>
            <option value={GRADUATE_VALUE}>Graduate (final grade)</option>
            <option value={SKIP_VALUE}>Skip this class</option>
            {allSections
              .filter((s) => s.id !== section.id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  Promote to {s.grade}, Section {s.section}
                </option>
              ))}
          </Select>
        </div>
      </div>

      {expanded && !isSkip && (
        <div className="divide-y divide-border">
          {rosterLoading ? (
            <p className="px-4 py-6 text-center text-sm text-muted">Loading roster...</p>
          ) : roster.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">This class has no enrolled students.</p>
          ) : (
            roster.map((student) => (
              <label key={student.id} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={!excluded.has(student.id)}
                  onChange={() => onToggleExclude(student.id)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                <Avatar seed={student.photoSeed} size={26} />
                <span className="text-sm font-medium text-navy-900">{student.name}</span>
                <span className="text-xs text-muted">{student.rollNo}</span>
                {excluded.has(student.id) && (
                  <span className="ml-auto text-xs font-semibold text-warning">Held back — stays in this class</span>
                )}
              </label>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default function ClassMigrationPage() {
  const { user } = useSession();
  const { data: campuses = [] } = useCampuses();
  const [campusId, setCampusId] = useState("");
  const effectiveCampusId = campusId || user?.campusId || campuses[0]?.id || "";

  const { data: allCampusSections = [] } = useClassSections({ campusId: effectiveCampusId || undefined });
  // Migration is within one campus, and grades are campus-scoped — only
  // the selected campus's grade list is relevant (and fetchable).
  const { data: grades = [] } = useGrades(effectiveCampusId || undefined);

  const sortedSections = [...allCampusSections].sort((a, b) => {
    const orderA = grades.find((g) => g.id === a.gradeId)?.displayOrder ?? 0;
    const orderB = grades.find((g) => g.id === b.gradeId)?.displayOrder ?? 0;
    return orderA - orderB || a.section.localeCompare(b.section);
  });
  const sectionIds = sortedSections.map((s) => s.id);
  const rosterQueries = useStudentsForClassSections(sectionIds);
  const rosters: Record<string, Student[]> = {};
  sectionIds.forEach((id, index) => {
    rosters[id] = rosterQueries[index]?.data ?? [];
  });
  const rostersLoading = rosterQueries.some((q) => q.isLoading);

  const [targetChoices, setTargetChoices] = useState<Record<string, TargetChoice | undefined>>({});
  const [excluded, setExcluded] = useState<Record<string, Set<string>>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const migrateBatch = useMigrateStudentsBatch();
  const { toast, showToast, dismiss } = useToast();

  // Re-seed suggested targets whenever the campus (or its section/grade
  // data) changes — but only for sections we haven't already got a choice
  // for, so switching back and forth doesn't wipe out manual overrides.
  useEffect(() => {
    if (allCampusSections.length === 0 || grades.length === 0) return;
    setTargetChoices((prev) => {
      const next = { ...prev };
      for (const section of allCampusSections) {
        if (next[section.id] === undefined) {
          next[section.id] = suggestTarget(section, allCampusSections, grades);
        }
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveCampusId, allCampusSections.length, grades.length]);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleExclude = (sectionId: string, studentId: string) => {
    setExcluded((prev) => {
      const next = new Set(prev[sectionId] ?? []);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return { ...prev, [sectionId]: next };
    });
  };

  const buildGroups = (): MigrationGroup[] => {
    const promoteByTarget = new Map<string, string[]>();
    const graduateIds: string[] = [];
    for (const section of sortedSections) {
      const choice = targetChoices[section.id];
      if (!choice || choice.type === "SKIP") continue;
      const excludedSet = excluded[section.id] ?? new Set<string>();
      const includedIds = (rosters[section.id] ?? []).filter((s) => !excludedSet.has(s.id)).map((s) => s.id);
      if (includedIds.length === 0) continue;
      if (choice.type === "PROMOTE") {
        promoteByTarget.set(choice.targetClassSectionId, [...(promoteByTarget.get(choice.targetClassSectionId) ?? []), ...includedIds]);
      } else {
        graduateIds.push(...includedIds);
      }
    }
    const groups: MigrationGroup[] = [];
    for (const [targetClassSectionId, studentIds] of promoteByTarget) {
      groups.push({ type: "PROMOTE", studentIds, targetClassSectionId });
    }
    if (graduateIds.length > 0) groups.push({ type: "GRADUATE", studentIds: graduateIds });
    return groups;
  };

  const groups = buildGroups();
  const promotedCount = groups.filter((g) => g.type === "PROMOTE").reduce((sum, g) => sum + g.studentIds.length, 0);
  const graduatedCount = groups.find((g) => g.type === "GRADUATE")?.studentIds.length ?? 0;
  const heldBackCount = sortedSections.reduce((sum, s) => {
    const choice = targetChoices[s.id];
    if (!choice || choice.type === "SKIP") return sum;
    return sum + (excluded[s.id]?.size ?? 0);
  }, 0);

  const allResolved = sortedSections.length > 0 && sortedSections.every((s) => targetChoices[s.id] !== undefined);
  const nothingToRun = groups.length === 0;

  const runPromotion = async () => {
    setConfirmOpen(false);
    try {
      const result = await migrateBatch.mutateAsync(groups);
      showToast(
        "Promotion complete",
        `${result.promoted} student${result.promoted === 1 ? "" : "s"} promoted, ${result.graduated} graduated.`,
      );
      setTargetChoices({});
      setExcluded({});
      setExpanded(new Set());
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  return (
    <div>
      <SettingsTabs />
      <PageHeader
        title="Annual Class Promotion"
        description="Set every class's next-grade target on one screen and run the whole campus's promotion in a single step."
      />

      <div className="mb-5 flex items-start gap-3 rounded-lg border border-info bg-info-bg px-4 py-3 text-sm text-info">
        <Icon name="info" size={16} className="mt-0.5 shrink-0" />
        <p>
          The top-most grade&apos;s sections graduate automatically — nothing is deleted. Those students are marked
          Graduated and can be found (or, for a Super Admin, permanently deleted once truly old) from the{" "}
          <span className="font-semibold">Students Directory&apos;s Status filter</span>.
        </p>
      </div>

      <Card className="p-5">
        <Field label="Campus" className="max-w-xs">
          <Select value={effectiveCampusId} onChange={(e) => setCampusId(e.target.value)}>
            {campuses
              .filter((c) => c.status === "Active")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>
        </Field>
      </Card>

      <div className="mt-5 space-y-3">
        {sortedSections.map((section) => (
          <MigrationRow
            key={section.id}
            section={section}
            allSections={sortedSections}
            choice={targetChoices[section.id]}
            onChoiceChange={(choice) => setTargetChoices((prev) => ({ ...prev, [section.id]: choice }))}
            roster={rosters[section.id] ?? []}
            rosterLoading={rostersLoading}
            excluded={excluded[section.id] ?? new Set()}
            onToggleExclude={(studentId) => toggleExclude(section.id, studentId)}
            expanded={expanded.has(section.id)}
            onToggleExpand={() => toggleExpand(section.id)}
          />
        ))}
        {sortedSections.length === 0 && (
          <Card className="px-6 py-14 text-center text-sm text-muted">No class sections exist at this campus yet.</Card>
        )}
      </div>

      <Card className="mt-5 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-4 text-sm text-navy-900">
          <span className="flex items-center gap-1.5">
            <Icon name="trend-up" size={14} className="text-brand-600" />
            {promotedCount} promoted
          </span>
          <span className="flex items-center gap-1.5">
            <Icon name="cap" size={14} className="text-info" />
            {graduatedCount} graduating
          </span>
          {heldBackCount > 0 && (
            <span className="flex items-center gap-1.5">
              <Icon name="user-check" size={14} className="text-warning" />
              {heldBackCount} held back
            </span>
          )}
          {!allResolved && <span className="text-xs font-semibold text-critical">Every class needs an outcome selected before running.</span>}
        </div>
        <Button onClick={() => setConfirmOpen(true)} disabled={!allResolved || nothingToRun || migrateBatch.isPending}>
          <Icon name="trend-up" size={15} />
          Run Promotion
        </Button>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={runPromotion}
        title="Run annual promotion?"
        description={`${promotedCount} student${promotedCount === 1 ? "" : "s"} will be promoted, ${graduatedCount} will graduate, and ${heldBackCount} will be held back in their current class. This applies immediately across every class shown.`}
        confirmLabel={migrateBatch.isPending ? "Processing..." : "Run Promotion"}
        tone="brand"
      />

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
