const { prisma } = require("../config/prisma");

/**
 * Atomic, race-free per-(campus, year, month, gender, entityType) running
 * number. Uses a raw upsert-increment inside the caller's transaction so
 * two concurrent enrollment requests for the same campus/month/gender can
 * never receive the same sequence value — this is the fix for the
 * frontend mock's ID-collision bug (it had no sequence at all).
 *
 * Must be called with a Prisma transaction client (`tx`), not the base
 * `prisma` instance, so the sequence increment and the row insert commit
 * or roll back together.
 */
async function nextEnrollmentSequence(tx, { campusId, year, month, genderCode, entityType }) {
  // Prisma compiles a single-unique-key upsert to a native
  // `INSERT ... ON CONFLICT DO UPDATE` on PostgreSQL, so the increment
  // below is atomic under concurrent callers — two simultaneous
  // enrollments for the same campus/month/gender can never read-then-write
  // the same lastValue.
  const row = await tx.enrollmentSequenceCounter.upsert({
    where: {
      campusId_year_month_genderCode_entityType: { campusId, year, month, genderCode, entityType },
    },
    create: { campusId, year, month, genderCode, entityType, lastValue: 1 },
    update: { lastValue: { increment: 1 } },
    select: { lastValue: true },
  });
  return row.lastValue;
}

function padSequence(n) {
  return String(n).padStart(3, "0");
}

function yearMonthParts(date) {
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

/**
 * Builds the campus prefix shared by student and teacher IDs:
 * EWE-C{campusSequenceNumber}{yearYY}{month} — month is intentionally not
 * zero-padded, matching the format already approved on the frontend
 * (e.g. July -> "7", December -> "12").
 */
function idPrefix(campusSequenceNumber, date) {
  const { year, month } = yearMonthParts(date);
  const yearShort = String(year).slice(-2);
  return `EWE-C${campusSequenceNumber}${yearShort}${month}`;
}

/**
 * Generates a collision-free Student displayId:
 * EWE-C{campusSeq}{yy}{month}-{B|G}-St-{seq}
 */
async function generateStudentDisplayId(tx, { campusId, campusSequenceNumber, gender, date = new Date() }) {
  const { year, month } = yearMonthParts(date);
  const genderCode = gender === "MALE" ? "B" : "G";
  const seq = await nextEnrollmentSequence(tx, { campusId, year, month, genderCode, entityType: "STUDENT" });
  return `${idPrefix(campusSequenceNumber, date)}-${genderCode}-St-${padSequence(seq)}`;
}

/**
 * Generates a collision-free Teacher employeeId:
 * EWE-C{campusSeq}{yy}{month}-{M|F}-Te-{seq}
 */
async function generateTeacherEmployeeId(tx, { campusId, campusSequenceNumber, gender, date = new Date() }) {
  const { year, month } = yearMonthParts(date);
  const genderCode = gender === "MALE" ? "M" : "F";
  const seq = await nextEnrollmentSequence(tx, { campusId, year, month, genderCode, entityType: "TEACHER" });
  return `${idPrefix(campusSequenceNumber, date)}-${genderCode}-Te-${padSequence(seq)}`;
}

/**
 * Campus codes use the real DB-assigned sequenceNumber (autoincrement,
 * immutable once assigned) rather than the frontend mock's
 * `campuses.length + 1`, which breaks the moment any campus is archived.
 * Format: EWE-{sequenceNumber}{yy}{A|P}{hour}{minute} — matches the
 * frontend's approved visual format exactly.
 */
function generateCampusCode(sequenceNumber, date = new Date()) {
  const yearShort = String(date.getFullYear()).slice(-2);
  let hour = date.getHours();
  const minute = date.getMinutes();
  const meridiem = hour >= 12 ? "P" : "A";
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `EWE-${sequenceNumber}${yearShort}${meridiem}${hour}${String(minute).padStart(2, "0")}`;
}

module.exports = {
  generateStudentDisplayId,
  generateTeacherEmployeeId,
  generateCampusCode,
};
