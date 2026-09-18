/**
 * Persistent "Subject Plans" for the Subjects & Fee Setup page.
 *
 * A plan is a named, reusable set of subjects: configure one class, save
 * its subject list under a name ("Primary School Plan"), and apply that
 * exact set to any class — this session or months later — with one
 * click. Plans live in localStorage: they are an admin's personal
 * timesaver rather than shared school data, so no backend table or API
 * is involved (the apply action itself goes through the same
 * updateGrade PATCH the page already uses).
 */

export interface SubjectPlan {
  id: string;
  name: string;
  /** Subject names in plan order. Icons are deliberately NOT stored:
   * whatever icon each subject already has in the catalog wins when the
   * plan is applied, so editing an icon later never fights a stale
   * snapshot. */
  subjects: string[];
  createdAt: string;
}

const STORAGE_KEY = "ewe.subject-plans.v1";

/** SSR-safe read — Next.js prerenders pages, so anything touching
 * window must guard until after hydration. */
export function listSubjectPlans(): SubjectPlan[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is SubjectPlan =>
        !!p && typeof p === "object" && typeof (p as SubjectPlan).id === "string" && typeof (p as SubjectPlan).name === "string" && Array.isArray((p as SubjectPlan).subjects),
    );
  } catch {
    return [];
  }
}

function persist(plans: SubjectPlan[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
}

export function saveSubjectPlan(name: string, subjects: string[]): SubjectPlan {
  const trimmed = name.trim();
  const plan: SubjectPlan = {
    id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: trimmed,
    subjects: subjects.map((s) => s.trim()).filter(Boolean),
    createdAt: new Date().toISOString(),
  };
  persist([...listSubjectPlans(), plan]);
  return plan;
}

/** Returns the remaining plans (i.e. call this to update state). */
export function deleteSubjectPlan(id: string): SubjectPlan[] {
  const remaining = listSubjectPlans().filter((p) => p.id !== id);
  persist(remaining);
  return remaining;
}

/** Case-insensitive merge of a plan into a class's existing subjects —
 * already-present ones are skipped (no duplicate rows), missing ones are
 * appended in plan order. Pure function so the panel can preview the
 * exact payload before any request fires. */
export function mergeSubjectList(existing: string[], planSubjects: string[]): string[] {
  const existingLower = new Set(existing.map((s) => s.toLowerCase()));
  return [...existing, ...planSubjects.filter((s) => !existingLower.has(s.toLowerCase()))];
}
