/** The one place that formats a class section's display name — "ECD 1 (A)"
 * instead of the older "ECD 1, Section A" style, so every page shows the
 * same label. */
export function classLabel(grade: string, section: string): string {
  return `${grade} (${section})`;
}
