type Gender = "Male" | "Female";

function idPrefix(campusNumber: number, date: Date): string {
  const yearShort = String(date.getFullYear()).slice(-2);
  const month = date.getMonth() + 1;
  return `EWE-C${campusNumber}${yearShort}${month}`;
}

/** Builds the auto generated Student ID: EWE, the campus sequence number,
 * two digit year, and numeric month, followed by Boy or Girl and the
 * Student suffix. Example: campus 1, July 2026, Male -> EWE-C1267-B-St */
export function generateStudentId(campusNumber: number, gender: Gender, date: Date): string {
  const genderLetter = gender === "Male" ? "B" : "G";
  return `${idPrefix(campusNumber, date)}-${genderLetter}-St`;
}

/** Builds the auto generated Teacher ID using the same campus, year, and
 * month segments as the student ID, followed by Male or Female and the
 * Teacher suffix. Example: campus 1, July 2026, Male -> EWE-C1267-M-Te */
export function generateTeacherId(campusNumber: number, gender: Gender, date: Date): string {
  const genderLetter = gender === "Male" ? "M" : "F";
  return `${idPrefix(campusNumber, date)}-${genderLetter}-Te`;
}
