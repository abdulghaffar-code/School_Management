const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { writeAuditLog } = require("./audit.service");

// JS Date.getDay() is 0 (Sunday) through 6 (Saturday) — map that onto the
// schema's DayOfWeek enum used by SchoolSettings.workingDays.
const JS_DAY_TO_DAY_OF_WEEK = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

/**
 * Normalizes to a UTC-midnight Date representing the same calendar date the
 * caller intended — built from UTC components, not local ones. z.coerce.date()
 * parses a "YYYY-MM-DD" string as UTC midnight, so reading it back via
 * getFullYear()/getMonth()/getDate() (local-timezone accessors) and
 * reconstructing with the local Date constructor silently shifts the date
 * by a day on any server not running in UTC (confirmed on this Asia/Karachi
 * deployment). Using the UTC accessors/constructor throughout keeps the
 * stored @db.Date value — and every comparison against it — timezone-safe.
 */
function toDateOnly(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function formatDate(date) {
  return date.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

/** The server's local "today" as a UTC-midnight Date, comparable directly
 * against a toDateOnly()-normalized value — same construction as
 * attendance.service.js's toLocalDateOnly. */
function todayDateOnly() {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function serializeHoliday(holiday) {
  return {
    id: holiday.id,
    date: holiday.date,
    name: holiday.name,
    description: holiday.description,
  };
}

async function listHolidays() {
  const holidays = await prisma.holiday.findMany({ orderBy: { date: "asc" } });
  return holidays.map(serializeHoliday);
}

async function getHolidayById(id) {
  const holiday = await prisma.holiday.findUnique({ where: { id } });
  if (!holiday) throw AppError.notFound("Holiday not found.");
  return serializeHoliday(holiday);
}

async function createHoliday(input, actorUserId, req) {
  const date = toDateOnly(input.date);
  const existing = await prisma.holiday.findUnique({ where: { date } });
  if (existing) {
    throw AppError.conflict(`A holiday (${existing.name}) is already set for ${formatDate(date)}.`);
  }

  const holiday = await prisma.holiday.create({
    data: { date, name: input.name, description: input.description, createdByUserId: actorUserId },
  });

  await writeAuditLog({ actorUserId, action: "CREATE_HOLIDAY", entityType: "Holiday", entityId: holiday.id, afterData: input, req });
  return serializeHoliday(holiday);
}

async function updateHoliday(id, input, actorUserId, req) {
  const existing = await prisma.holiday.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Holiday not found.");

  const nextDate = input.date ? toDateOnly(input.date) : existing.date;
  if (input.date && nextDate.getTime() !== existing.date.getTime()) {
    const clash = await prisma.holiday.findUnique({ where: { date: nextDate } });
    if (clash) throw AppError.conflict(`A holiday (${clash.name}) is already set for ${formatDate(nextDate)}.`);
  }

  const holiday = await prisma.holiday.update({
    where: { id },
    data: { date: nextDate, name: input.name ?? existing.name, description: input.description ?? existing.description },
  });

  await writeAuditLog({ actorUserId, action: "UPDATE_HOLIDAY", entityType: "Holiday", entityId: id, beforeData: existing, afterData: input, req });
  return serializeHoliday(holiday);
}

async function deleteHoliday(id, actorUserId, req) {
  const existing = await prisma.holiday.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Holiday not found.");

  await prisma.holiday.delete({ where: { id } });
  await writeAuditLog({ actorUserId, action: "DELETE_HOLIDAY", entityType: "Holiday", entityId: id, beforeData: existing, req });
}

/**
 * The single enforcement point attendance.service.js calls before writing a
 * new attendance mark for a date — blocks both non-working weekdays (per
 * SchoolSettings.workingDays) and explicit Holiday rows. Deliberately not
 * called from attendance edits (updateStudentAttendance) — a holiday added
 * retroactively must never lock out correcting an already-existing mark.
 */
async function assertAttendanceMarkableDate(date) {
  const dayOnly = toDateOnly(date);

  if (dayOnly.getTime() > todayDateOnly().getTime()) {
    throw AppError.conflict("Attendance cannot be marked for a future date.");
  }

  const settings = await prisma.schoolSettings.findUnique({ where: { id: 1 } });
  if (settings && !settings.workingDays.includes(JS_DAY_TO_DAY_OF_WEEK[dayOnly.getUTCDay()])) {
    throw AppError.conflict(`${formatDate(dayOnly)} is not a working day.`);
  }

  const holiday = await prisma.holiday.findUnique({ where: { date: dayOnly } });
  if (holiday) {
    throw AppError.conflict(`${formatDate(dayOnly)} is marked as a holiday (${holiday.name}).`);
  }
}

module.exports = {
  listHolidays,
  getHolidayById,
  createHoliday,
  updateHoliday,
  deleteHoliday,
  assertAttendanceMarkableDate,
};
