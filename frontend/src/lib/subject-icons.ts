/** Shared icon tint palette for grade subject badges, used on both the
 * Subject and Fee Setup page and anywhere a student's enrolled subjects are
 * displayed, so the same subject always renders with the same color. */
/** Icon options for subject pickers across the app (Quick Add panel,
 * SubjectModal, plans panel) — single source so adding a new tint means
 * one edit here, not one per panel. */
export const SUBJECT_ICON_OPTIONS = [
  { value: "calculator", label: "Calculator" },
  { value: "atom", label: "Atom" },
  { value: "flask", label: "Flask" },
  { value: "book", label: "Book" },
  { value: "globe", label: "Globe" },
  { value: "bar-chart", label: "Bar Chart" },
  { value: "landmark", label: "Landmark" },
  { value: "cap", label: "Graduation Cap" },
] as const;

export const SUBJECT_ICON_TINTS: Record<string, string> = {
  calculator: "bg-blue-50 text-blue-600",
  atom: "bg-emerald-50 text-emerald-600",
  flask: "bg-teal-50 text-teal-600",
  book: "bg-indigo-50 text-indigo-600",
  globe: "bg-sky-50 text-sky-600",
  "bar-chart": "bg-amber-50 text-amber-600",
  landmark: "bg-rose-50 text-rose-600",
  cap: "bg-violet-50 text-violet-600",
};
