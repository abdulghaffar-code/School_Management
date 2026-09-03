/** Formats a full backend ISO datetime/date string (e.g. "2014-12-31T00:00:00.000Z")
 * into a short display date (e.g. "31 Dec 2014"). Returns the original value
 * unchanged if it isn't a parseable date, so a caller passing an
 * already-human string never sees blank text. */
export function formatDisplayDate(value?: string | null): string {
  if (!value) return "Not provided";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}
