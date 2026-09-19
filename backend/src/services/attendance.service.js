const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { resolveCampusFilter, assertInCampusScope } = require("../utils/campusFilter");
const { writeAuditLog } = require("./audit.service");
const { assertAttendanceMarkableDate } = require("./holiday.service");

/**
 * Builds a UTC-midnight Date — the only representation that round-trips
 * exactly through a @db.Date column. Prisma reads a @db.Date column's
 * calendar day from the UTC portion of the JS Date instant it's given, so a
 * LOCAL-midnight Date (e.g. `new Date(y, m, d)`) silently truncates to the
 * previous UTC day on any server ahead of UTC — confirmed live on this
 * Asia/Karachi (UTC+5) deployment, where every attendance date was being
 * stored one calendar day earlier than intended.
 */
function utcDate(year, month, day) {
  return new Date(Date.UTC(year, month, day));
}

/**
 * Normalizes an already-UTC-midnight Date (e.g. from z.coerce.date() on a
 * "YYYY-MM-DD" input, which the ECMAScript spec parses as UTC midnight) by
 * rebuilding it from its UTC components. A no-op for a clean date-only
 * input; a safety net if a caller ever passes a full timestamp.
 */
function toDateOnly(date) {
  return utcDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/**
 * Same normalization, but for "the current moment" — reads the server's
 * LOCAL calendar day (the school's actual "today", since this deployment's
 * local timezone is the school's own), then builds a UTC-midnight Date for
 * it. Local (not UTC) accessors are deliberate here: unlike toDateOnly's
 * already-UTC-normalized input, `now` is a live timestamp, and "today" must
 * mean the school's local today, not UTC's.
 */
function toLocalDateOnly(date) {
  return utcDate(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * A teacher may only mark attendance for their OWN homeroom class — not
 * just any class they teach a period in. Cross-campus roles and
 * non-teacher elevated roles (e.g. accountant covering for someone) bypass
 * this check; their access is governed by the `attendance:create`
 * permission alone.
 */
async function assertTeacherCanMarkClass(actorUser, classSectionId) {
  if (actorUser.role.isCrossCampus) return;
  if (!actorUser.teacherProfile) return;

  const isHomeroom = await prisma.classSection.findFirst({ where: { id: classSectionId, teacherId: actorUser.teacherProfile.id } });
  if (!isHomeroom) {
    throw AppError.forbidden("You are not assigned to this class. Only the homeroom teacher can mark attendance for a class.");
  }
}

/** Same-day corrections stay open to whoever is marking; a *past* date's
 * attendance becomes Super-Admin-only to edit (mirrors the
 * role.shortCode !== "super_admin" pattern used for permanent-delete
 * guards elsewhere in this codebase). */
function assertAttendanceEditAllowed(actorUser, recordDate) {
  const today = toLocalDateOnly(new Date());
  if (recordDate.getTime() < today.getTime() && actorUser.role.shortCode !== "super_admin") {
    throw AppError.forbidden("Only a Super Admin can edit a past date's attendance.");
  }
}

function serializeStudentAttendance(row) {
  return {
    id: row.id,
    studentId: row.studentId,
    studentName: row.student?.name,
    classSectionId: row.classSectionId,
    date: row.date,
    status: row.status,
    remarks: row.remarks,
    editedAt: row.editedAt,
  };
}

/**
 * Bulk mark is an upsert on the (studentId, date) unique constraint —
 * re-submitting the same day's marks (e.g. correcting a typo before
 * finishing the session) simply overwrites, rather than throwing a
 * duplicate-key error. Genuine after-the-fact edits to historical
 * attendance go through the dedicated PATCH endpoint instead, which
 * stamps editedByUserId/editedAt for the audit trail.
 */
async function markStudentAttendance({ classSectionId, date, marks }, actorUser, req, campusScope) {
  await assertTeacherCanMarkClass(actorUser, classSectionId);
  await assertAttendanceMarkableDate(date);
  // This is an upsert (see below) — a non-super-admin re-submitting a PAST
  // date's marks would otherwise silently rewrite an already-recorded day
  // through this same "Save" call, bypassing the edit restriction entirely.
  assertAttendanceEditAllowed(actorUser, toDateOnly(date));

  const studentIds = marks.map((m) => m.studentId);
  const validStudents = await prisma.student.findMany({ where: { id: { in: studentIds }, classSectionId } });
  if (validStudents.length !== studentIds.length) {
    throw AppError.badRequest("One or more students do not belong to this class.");
  }
  // Class membership alone isn't enough — a cross-campus classSectionId
  // + student-id combo must never let a campus-scoped marker write
  // attendance rows for another campus's students.
  if (campusScope && validStudents.some((s) => s.campusId !== campusScope)) {
    throw AppError.forbidden("You can only mark attendance for your own campus's students.");
  }

  const dayOnly = toDateOnly(date);

  // Bulk upsert in a constant number of round trips: one read of the day's
  // existing rows, then ONE createMany for new rows plus updates only for
  // already-recorded ones, then one read back for the response. Prisma's
  // per-row upsert array instead issues ~2N queries — on a hosted database
  // each round trip costs latency, which made saving a full class's
  // attendance sit on "Saving..." for a very long time.
  const uniqueMarks = [...new Map(marks.map((m) => [m.studentId, m])).values()];
  const existingRows = await prisma.studentAttendance.findMany({
    where: { studentId: { in: uniqueMarks.map((m) => m.studentId) }, date: dayOnly },
    select: { studentId: true },
  });
  const alreadyMarkedIds = new Set(existingRows.map((r) => r.studentId));
  const toCreate = uniqueMarks.filter((m) => !alreadyMarkedIds.has(m.studentId));
  const toUpdate = uniqueMarks.filter((m) => alreadyMarkedIds.has(m.studentId));

  await prisma.$transaction([
    ...(toCreate.length > 0
      ? [
          prisma.studentAttendance.createMany({
            data: toCreate.map((mark) => ({
              studentId: mark.studentId,
              classSectionId,
              date: dayOnly,
              status: mark.status,
              remarks: mark.remarks,
              markedByUserId: actorUser.id,
            })),
            // Guards the findMany->create race window when two users save
            // the same day concurrently — the second save's duplicate is
            // skipped instead of violating the unique constraint.
            skipDuplicates: true,
          }),
        ]
      : []),
    ...toUpdate.map((mark) =>
      prisma.studentAttendance.update({
        where: { studentId_date: { studentId: mark.studentId, date: dayOnly } },
        data: { status: mark.status, remarks: mark.remarks },
      }),
    ),
  ]);

  const rows = await prisma.studentAttendance.findMany({
    where: { studentId: { in: uniqueMarks.map((m) => m.studentId) }, date: dayOnly },
    include: { student: true },
  });

  await writeAuditLog({
    actorUserId: actorUser.id,
    action: "MARK_STUDENT_ATTENDANCE",
    entityType: "ClassSection",
    entityId: classSectionId,
    afterData: { date: dayOnly, count: marks.length },
    req,
  });

  return rows.map(serializeStudentAttendance);
}

async function updateStudentAttendance(id, { status, remarks }, actorUser, req, campusScope) {
  const existing = await prisma.studentAttendance.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Attendance record not found.");

  // The record's student's campus must be inside the caller's scope —
  // otherwise a campus-scoped teacher/admin could rewrite another
  // campus's attendance history by id.
  const recordStudent = await prisma.student.findUnique({ where: { id: existing.studentId }, select: { campusId: true } });
  assertInCampusScope(recordStudent, campusScope, "Attendance record");

  await assertTeacherCanMarkClass(actorUser, existing.classSectionId);
  assertAttendanceEditAllowed(actorUser, existing.date);

  const updated = await prisma.studentAttendance.update({
    where: { id },
    data: { status, remarks, editedByUserId: actorUser.id, editedAt: new Date() },
    include: { student: true },
  });

  await writeAuditLog({
    actorUserId: actorUser.id,
    action: "EDIT_STUDENT_ATTENDANCE",
    entityType: "StudentAttendance",
    entityId: id,
    beforeData: { status: existing.status },
    afterData: { status },
    req,
  });

  return serializeStudentAttendance(updated);
}

async function listStudentAttendance(query, campusScope) {
  const effectiveCampusId = resolveCampusFilter(campusScope, query.campusId);
  const where = {
    ...(query.classSectionId ? { classSectionId: query.classSectionId } : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.from || query.to
      ? {
          date: {
            ...(query.from ? { gte: toDateOnly(query.from) } : {}),
            ...(query.to ? { lte: toDateOnly(query.to) } : {}),
          },
        }
      : {}),
    ...(query.date && !query.from && !query.to ? { date: toDateOnly(query.date) } : {}),
    ...(effectiveCampusId ? { student: { campusId: effectiveCampusId } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.studentAttendance.findMany({
      where,
      include: { student: true },
      orderBy: { date: "desc" },
      ...toPrismaPage(query),
    }),
    prisma.studentAttendance.count({ where }),
  ]);
  return { data: rows.map(serializeStudentAttendance), meta: buildMeta(query, total) };
}

function serializeTeacherAttendance(row) {
  return {
    id: row.id,
    teacherId: row.teacherId,
    teacherName: row.teacher?.name,
    date: row.date,
    status: row.status,
    remarks: row.remarks,
  };
}

async function markTeacherAttendance({ date, marks }, actorUserId, req, campusScope) {
  await assertAttendanceMarkableDate(date);

  // Same campus guard as markStudentAttendance: a campus-scoped admin
  // must not write attendance rows for another campus's teachers.
  const teacherIds = marks.map((m) => m.teacherId);
  if (campusScope && teacherIds.length > 0) {
    const outOfScope = await prisma.teacher.count({ where: { id: { in: teacherIds }, campusId: { not: campusScope } } });
    if (outOfScope > 0) {
      throw AppError.forbidden("You can only mark attendance for your own campus's teachers.");
    }
  }

  const dayOnly = toDateOnly(date);

  // Same constant-round-trip bulk upsert as markStudentAttendance —
  // per-row upserts made teacher roll-call just as slow to save.
  const uniqueMarks = [...new Map(marks.map((m) => [m.teacherId, m])).values()];
  const existingRows = await prisma.teacherAttendance.findMany({
    where: { teacherId: { in: uniqueMarks.map((m) => m.teacherId) }, date: dayOnly },
    select: { teacherId: true },
  });
  const alreadyMarkedIds = new Set(existingRows.map((r) => r.teacherId));
  const toCreate = uniqueMarks.filter((m) => !alreadyMarkedIds.has(m.teacherId));
  const toUpdate = uniqueMarks.filter((m) => alreadyMarkedIds.has(m.teacherId));

  await prisma.$transaction([
    ...(toCreate.length > 0
      ? [
          prisma.teacherAttendance.createMany({
            data: toCreate.map((mark) => ({
              teacherId: mark.teacherId,
              date: dayOnly,
              status: mark.status,
              remarks: mark.remarks,
              markedByUserId: actorUserId,
            })),
            skipDuplicates: true,
          }),
        ]
      : []),
    ...toUpdate.map((mark) =>
      prisma.teacherAttendance.update({
        where: { teacherId_date: { teacherId: mark.teacherId, date: dayOnly } },
        data: { status: mark.status, remarks: mark.remarks },
      }),
    ),
  ]);

  const rows = await prisma.teacherAttendance.findMany({
    where: { teacherId: { in: uniqueMarks.map((m) => m.teacherId) }, date: dayOnly },
    include: { teacher: true },
  });

  await writeAuditLog({ actorUserId, action: "MARK_TEACHER_ATTENDANCE", entityType: "TeacherAttendance", afterData: { date: dayOnly, count: marks.length }, req });
  return rows.map(serializeTeacherAttendance);
}

async function listTeacherAttendance(query, campusScope) {
  const effectiveCampusId = resolveCampusFilter(campusScope, query.campusId);
  const where = {
    ...(query.teacherId ? { teacherId: query.teacherId } : {}),
    ...(query.date ? { date: toDateOnly(query.date) } : {}),
    ...(effectiveCampusId ? { teacher: { campusId: effectiveCampusId } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.teacherAttendance.findMany({ where, include: { teacher: true }, orderBy: { date: "desc" }, ...toPrismaPage(query) }),
    prisma.teacherAttendance.count({ where }),
  ]);
  return { data: rows.map(serializeTeacherAttendance), meta: buildMeta(query, total) };
}

// ---------------------------------------------------------------------------
// Summaries — real replacements for the frontend's fabricated
// attendance-history.ts (which hashed an entity's id to fake a plausible
// history). These read real StudentAttendance/TeacherAttendance rows.
// ---------------------------------------------------------------------------

/** Clamps the "which of the `monthsBack` tiles is the detail view showing"
 * offset (0 = the current month, the last/rightmost tile) into range —
 * a bad/out-of-range query param falls back to the current month rather
 * than producing a nonsensical detail view. */
function clampMonthsAgo(monthsAgo, monthsBack) {
  const n = Number(monthsAgo);
  if (!Number.isInteger(n) || n < 0) return 0;
  return Math.min(n, monthsBack - 1);
}

/** Full-history month counts, shared by the student and teacher summary
 * builders: one aggregate per month from `start` to now, labelled for the
 * year-grouped overview ("Jan" + year) so distant months stay
 * unambiguous. */
async function monthlyPercentages(model, idField, entityId, monthsBack, now) {
  const monthly = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const start = utcDate(now.getFullYear(), now.getMonth() - i, 1);
    const end = utcDate(now.getFullYear(), now.getMonth() - i + 1, 1);
    const [presentCount, totalCount] = await Promise.all([
      model.count({ where: { [idField]: entityId, date: { gte: start, lt: end }, status: "PRESENT" } }),
      model.count({ where: { [idField]: entityId, date: { gte: start, lt: end } } }),
    ]);
    monthly.push({
      label: start.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
      month: start.getUTCMonth() + 1,
      year: start.getUTCFullYear(),
      percent: totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : null,
      // Day counts power the profile panel's "how many days present this
      // month / this year" figures.
      presentDays: presentCount,
      totalDays: totalCount,
    });
  }
  return monthly;
}

/** Custom date-range summary for the profile panels' "from–to" search:
 * aggregates every attendance record in [from, to] into
 * present/absent/other counts plus a per-day status list — so the UI can
 * show "kitne din present, kitne absent" for any window the user picks,
 * not just calendar months. */
async function getStudentAttendanceRange(studentId, from, to, campusScope) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) throw AppError.notFound("Student not found.");
  assertInCampusScope(student, campusScope, "Student");
  return attendanceRangeSummary(prisma.studentAttendance, { studentId }, from, to);
}

async function getTeacherAttendanceRange(teacherId, from, to, campusScope) {
  const teacher = await prisma.teacher.findUnique({ where: { id: teacherId } });
  if (!teacher) throw AppError.notFound("Teacher not found.");
  assertInCampusScope(teacher, campusScope, "Teacher");
  return attendanceRangeSummary(prisma.teacherAttendance, { teacherId }, from, to);
}

/** Shared aggregation for a [from, to] window: counts by status plus a
 * day-by-day breakdown (newest first). */
async function attendanceRangeSummary(model, idWhere, from, to) {
  const fromDate = new Date(`${from}T00:00:00.000Z`);
  const toDate = new Date(`${to}T00:00:00.000Z`);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    throw AppError.badRequest("Invalid date range.");
  }
  if (fromDate > toDate) throw AppError.badRequest("From date must be on or before the to date.");

  const rows = await model.findMany({
    where: { ...idWhere, date: { gte: fromDate, lte: toDate } },
    orderBy: [{ date: "desc" }],
  });

  let present = 0;
  let absent = 0;
  let other = 0;
  const dayStatuses = rows.map((row) => {
    if (row.status === "PRESENT") present += 1;
    else if (row.status === "ABSENT") absent += 1;
    else other += 1;
    return {
      date: row.date.toISOString().slice(0, 10),
      weekday: row.date.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }),
      status: row.status.toLowerCase(),
    };
  });

  return {
    from,
    to,
    presentDays: present,
    absentDays: absent,
    otherDays: other,
    markedDays: rows.length,
    rate: rows.length > 0 ? Math.round((present / rows.length) * 100) : null,
    days: dayStatuses,
  };
}

/** Groups a flat oldest→newest month list into newest-year-first year
 * blocks (months stay oldest→newest inside each year) for the profile
 * attendance panel's year selector. */
function groupMonthsByYear(monthly) {
  const byYear = new Map();
  for (const entry of monthly) {
    if (!byYear.has(entry.year)) byYear.set(entry.year, []);
    byYear.get(entry.year).push(entry);
  }
  return [...byYear.entries()].sort((a, b) => b[0] - a[0]).map(([year, months]) => ({ year, months }));
}

async function getStudentAttendanceSummary(studentId, monthsBack = 6, monthsAgo = 0, campusScope, all = false) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) throw AppError.notFound("Student not found.");
  assertInCampusScope(student, campusScope, "Student");
  const targetMonthsAgo = clampMonthsAgo(monthsAgo, monthsBack);

  const now = new Date();
  // all=true widens the window to the student's ENTIRE enrollment (or five
  // years, whichever is shorter) and additionally returns the year-grouped
  // overview — the profile page's full-history view. Same data shape as
  // the 6-month view otherwise.
  const windowMonths = all
    ? Math.max(
        1,
        (now.getFullYear() - student.enrollmentDate.getFullYear()) * 12 + (now.getMonth() - student.enrollmentDate.getMonth()) + 1,
      )
    : monthsBack;
  const monthly = await monthlyPercentages(prisma.studentAttendance, "studentId", studentId, windowMonths, now);

  // The "detail" month — defaults to the current month (targetMonthsAgo=0,
  // the same as before this was made selectable) but can be any of the
  // `monthsBack` tiles above, so clicking an older month in the overview
  // strip shows that month's actual day-by-day grid instead of always
  // today's.
  const monthStart = utcDate(now.getFullYear(), now.getMonth() - targetMonthsAgo, 1);
  const monthEnd = utcDate(now.getFullYear(), now.getMonth() - targetMonthsAgo + 1, 1);
  const daily = await prisma.studentAttendance.findMany({
    where: { studentId, date: { gte: monthStart, lt: monthEnd } },
    orderBy: { date: "asc" },
  });

  return {
    monthLabel: monthStart.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
    periodYear: monthStart.getUTCFullYear(),
    periodMonth: monthStart.getUTCMonth() + 1,
    monthlySummary: monthly,
    // Only present in the full-history view — year-grouped month blocks
    // for the profile panel's year selector.
    ...(all ? { years: groupMonthsByYear(monthly) } : {}),
    days: daily.map((d) => ({ day: d.date.getUTCDate(), status: d.status.toLowerCase() })),
  };
}

async function getTeacherAttendanceSummary(teacherId, monthsBack = 6, monthsAgo = 0, campusScope, all = false) {
  const teacher = await prisma.teacher.findUnique({ where: { id: teacherId } });
  if (!teacher) throw AppError.notFound("Teacher not found.");
  assertInCampusScope(teacher, campusScope, "Teacher");
  const targetMonthsAgo = clampMonthsAgo(monthsAgo, monthsBack);

  const now = new Date();
  // Mirror of the student summary's all=true full-history window (bounded
  // by the teacher's joining date instead of an enrollment date).
  const windowMonths = all
    ? Math.max(1, (now.getFullYear() - teacher.joiningDate.getFullYear()) * 12 + (now.getMonth() - teacher.joiningDate.getMonth()) + 1)
    : monthsBack;
  const monthly = await monthlyPercentages(prisma.teacherAttendance, "teacherId", teacherId, windowMonths, now);

  const monthStart = utcDate(now.getFullYear(), now.getMonth() - targetMonthsAgo, 1);
  const monthEnd = utcDate(now.getFullYear(), now.getMonth() - targetMonthsAgo + 1, 1);
  const daily = await prisma.teacherAttendance.findMany({ where: { teacherId, date: { gte: monthStart, lt: monthEnd } }, orderBy: { date: "asc" } });

  return {
    monthLabel: monthStart.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
    periodYear: monthStart.getUTCFullYear(),
    periodMonth: monthStart.getUTCMonth() + 1,
    monthlySummary: monthly,
    ...(all ? { years: groupMonthsByYear(monthly) } : {}),
    days: daily.map((d) => ({ day: d.date.getUTCDate(), status: d.status.toLowerCase() })),
  };
}

/** Today's present/absent % across the campus, for the dashboard. */
async function getAttendanceOverview(campusScope, queryCampusId) {
  const effectiveCampusId = resolveCampusFilter(campusScope, queryCampusId);
  const today = toLocalDateOnly(new Date());

  const studentWhere = { date: today, ...(effectiveCampusId ? { student: { campusId: effectiveCampusId } } : {}) };
  const [studentTotal, studentPresent] = await Promise.all([
    prisma.studentAttendance.count({ where: studentWhere }),
    prisma.studentAttendance.count({ where: { ...studentWhere, status: "PRESENT" } }),
  ]);

  const teacherWhere = { date: today, ...(effectiveCampusId ? { teacher: { campusId: effectiveCampusId } } : {}) };
  const [teacherTotal, teacherPresent] = await Promise.all([
    prisma.teacherAttendance.count({ where: teacherWhere }),
    prisma.teacherAttendance.count({ where: { ...teacherWhere, status: "PRESENT" } }),
  ]);

  return {
    studentAttendanceRate: studentTotal > 0 ? Math.round((studentPresent / studentTotal) * 100) : null,
    teacherAttendanceRate: teacherTotal > 0 ? Math.round((teacherPresent / teacherTotal) * 100) : null,
    studentsMarkedToday: studentTotal,
    teachersMarkedToday: teacherTotal,
  };
}

module.exports = {
  markStudentAttendance,
  updateStudentAttendance,
  listStudentAttendance,
  markTeacherAttendance,
  listTeacherAttendance,
  getStudentAttendanceSummary,
  getTeacherAttendanceSummary,
  getStudentAttendanceRange,
  getTeacherAttendanceRange,
  getAttendanceOverview,
};
