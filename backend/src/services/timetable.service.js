const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { assertInCampusScope } = require("../utils/campusFilter");
const { writeAuditLog } = require("./audit.service");

// ---------------------------------------------------------------------------
// School-wide working days
// ---------------------------------------------------------------------------

async function getWorkingDays() {
  // Find-then-create, not upsert — this runs on effectively every page
  // load (any date-blocking check calls it), and an upsert with an empty
  // `update: {}` is still a write *operation* even when it changes nothing,
  // which used to fire the realtime "data:changed" broadcast on every call
  // once the row already existed (the common case) — a self-sustaining
  // refetch loop, since useWorkingDays() is itself one of the queries that
  // broadcast triggers to refetch. Same idiom as ensureMonthlyInvoice /
  // ensureMonthlySalaryRecord: only write when the row is truly missing.
  const existing = await prisma.schoolSettings.findUnique({ where: { id: 1 } });
  if (existing) return existing.workingDays;
  const created = await prisma.schoolSettings.create({ data: { id: 1 } });
  return created.workingDays;
}

async function updateWorkingDays(workingDays, actorUserId, req) {
  const settings = await prisma.schoolSettings.upsert({
    where: { id: 1 },
    create: { id: 1, workingDays },
    update: { workingDays },
  });
  await writeAuditLog({ actorUserId, action: "UPDATE_WORKING_DAYS", entityType: "SchoolSettings", entityId: "1", afterData: { workingDays }, req });
  return settings.workingDays;
}

// ---------------------------------------------------------------------------
// Period schedule versions
// ---------------------------------------------------------------------------

function serializeVersion(version) {
  const defs = version.slotDefs.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  // A version is "PER_DAY" the moment any of its slot defs is scoped to a
  // specific day rather than ALL_DAYS — the create/update paths below only
  // ever write it consistently (all-ALL_DAYS or all-specific), so this is
  // an unambiguous derived flag, not a stored one.
  const scheduleMode = defs.some((d) => d.dayOfWeek !== "ALL_DAYS") ? "PER_DAY" : "UNIFORM";
  return {
    id: version.id,
    effectiveYear: version.effectiveYear,
    effectiveMonth: version.effectiveMonth,
    label: version.label,
    scheduleMode,
    periods: defs.map((p) => ({
      id: p.id,
      label: p.label,
      start: p.startTime,
      end: p.endTime,
      isBreak: p.isBreak,
      dayOfWeek: p.dayOfWeek === "ALL_DAYS" ? null : p.dayOfWeek,
    })),
  };
}

async function listPeriodScheduleVersions() {
  const versions = await prisma.periodScheduleVersion.findMany({
    include: { slotDefs: true },
    orderBy: [{ effectiveYear: "asc" }, { effectiveMonth: "asc" }],
  });
  return versions.map(serializeVersion);
}

/** Assigns each period def a sortOrder scoped to its own day group (rather
 * than a single flat array index) — in per-day mode, Monday's periods and
 * Tuesday's periods each start their own 0-based sequence, so "period 1"
 * resolves correctly per day instead of drifting based on submission order.
 * In uniform mode every def shares the one ALL_DAYS group, matching the
 * original flat-index behavior exactly. */
function withPerDaySortOrder(periods) {
  const counters = {};
  return periods.map((period) => {
    const key = period.dayOfWeek ?? "ALL_DAYS";
    counters[key] = (counters[key] ?? -1) + 1;
    return { ...period, dayOfWeek: key, sortOrder: counters[key] };
  });
}

async function createPeriodScheduleVersion(input, actorUserId, req) {
  const version = await prisma.$transaction(async (tx) => {
    const created = await tx.periodScheduleVersion.create({
      data: {
        effectiveYear: input.effectiveYear,
        effectiveMonth: input.effectiveMonth,
        label: input.label,
        createdByUserId: actorUserId,
      },
    });
    for (const period of withPerDaySortOrder(input.periods)) {
      await tx.periodSlotDef.create({
        data: {
          versionId: created.id,
          label: period.label,
          startTime: period.startTime,
          endTime: period.endTime,
          isBreak: period.isBreak,
          sortOrder: period.sortOrder,
          dayOfWeek: period.dayOfWeek,
        },
      });
    }
    return tx.periodScheduleVersion.findUnique({ where: { id: created.id }, include: { slotDefs: true } });
  });

  await writeAuditLog({ actorUserId, action: "CREATE_PERIOD_SCHEDULE_VERSION", entityType: "PeriodScheduleVersion", entityId: version.id, afterData: input, req });
  return serializeVersion(version);
}

async function updatePeriodScheduleVersion(id, input, actorUserId, req) {
  const existing = await prisma.periodScheduleVersion.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Period schedule version not found.");

  const version = await prisma.$transaction(async (tx) => {
    await tx.periodScheduleVersion.update({ where: { id }, data: { label: input.label } });

    if (input.periods) {
      // Replacing the period slot definitions in place: TimetableSlot rows
      // that reference the deleted defs are removed via onDelete behavior
      // is NOT cascading here on purpose (see schema) — guard explicitly
      // so an accidental period-structure edit can't silently orphan
      // assigned slots.
      const assignedCount = await tx.timetableSlot.count({ where: { versionId: id } });
      if (assignedCount > 0) {
        throw AppError.conflict("This schedule version already has class assignments. Remove them before changing its period structure.");
      }
      await tx.periodSlotDef.deleteMany({ where: { versionId: id } });
      for (const period of withPerDaySortOrder(input.periods)) {
        await tx.periodSlotDef.create({
          data: {
            versionId: id,
            label: period.label,
            startTime: period.startTime,
            endTime: period.endTime,
            isBreak: period.isBreak,
            sortOrder: period.sortOrder,
            dayOfWeek: period.dayOfWeek,
          },
        });
      }
    }

    return tx.periodScheduleVersion.findUnique({ where: { id }, include: { slotDefs: true } });
  });

  await writeAuditLog({ actorUserId, action: "UPDATE_PERIOD_SCHEDULE_VERSION", entityType: "PeriodScheduleVersion", entityId: id, beforeData: existing, afterData: input, req });
  return serializeVersion(version);
}

// ---------------------------------------------------------------------------
// Timetable slots
// ---------------------------------------------------------------------------

function serializeSlot(slot) {
  return {
    id: slot.id,
    versionId: slot.versionId,
    day: slot.dayOfWeek,
    periodLabel: slot.periodSlotDef.label,
    start: slot.periodSlotDef.startTime,
    end: slot.periodSlotDef.endTime,
    classSectionId: slot.classSectionId,
    className: `${slot.classSection.grade.name}, Section ${slot.classSection.section}`,
    subject: slot.subject.name,
    subjectId: slot.subjectId,
    teacherId: slot.teacherId,
    teacherName: slot.teacher.name,
  };
}

const slotInclude = { periodSlotDef: true, subject: true, teacher: true, classSection: { include: { grade: true } } };

async function getClassTimetable(classSectionId, campusScope) {
  const classSection = await prisma.classSection.findUnique({ where: { id: classSectionId }, select: { campusId: true } });
  if (!classSection) throw AppError.notFound("Class section not found.");
  // TimetableSlot itself carries no campusId — its campus is the class
  // section's. Without this check, a campus-scoped caller could read any
  // campus's weekly roster by editing the id in the URL. 404, not 3 —
  // don't confirm another campus's class exists.
  assertInCampusScope(classSection, campusScope, "Class section");
  const slots = await prisma.timetableSlot.findMany({ where: { classSectionId }, include: slotInclude });
  return slots.map(serializeSlot);
}

async function getTeacherTimetable(teacherId, campusScope) {
  const teacher = await prisma.teacher.findUnique({ where: { id: teacherId }, select: { campusId: true } });
  if (!teacher) throw AppError.notFound("Teacher not found.");
  assertInCampusScope(teacher, campusScope, "Teacher");
  const slots = await prisma.timetableSlot.findMany({ where: { teacherId }, include: slotInclude });
  return slots.map(serializeSlot);
}

/** The first non-break period *for a given day* — lowest `sortOrder` among
 * a version's `isBreak: false` slot defs that apply to that day, i.e.
 * either a day-specific def (per-day mode) or an ALL_DAYS def (uniform
 * mode, matching the original behavior since every def shares that one
 * group there). */
async function getFirstPeriodSlotDef(versionId, dayOfWeek) {
  return prisma.periodSlotDef.findFirst({
    where: { versionId, isBreak: false, dayOfWeek: { in: ["ALL_DAYS", dayOfWeek] } },
    orderBy: { sortOrder: "asc" },
  });
}

/** Every day's own "period 1" def id — in uniform mode this is the single
 * shared ALL_DAYS def (one id); in per-day mode it's one id per day that
 * actually has a non-break def. Used by syncHomeroomTeacher so the
 * homeroom lookup covers the whole week regardless of which mode is in
 * effect. */
async function getFirstPeriodSlotDefIds(tx, versionId) {
  const defs = await tx.periodSlotDef.findMany({ where: { versionId, isBreak: false }, orderBy: { sortOrder: "asc" } });
  const seenGroups = new Set();
  const ids = [];
  for (const def of defs) {
    if (seenGroups.has(def.dayOfWeek)) continue;
    seenGroups.add(def.dayOfWeek);
    ids.push(def.id);
  }
  return ids;
}

/**
 * Keeps ClassSection.teacherId in sync with "whoever teaches period 1" —
 * the homeroom teacher is derived, never manually chosen (see
 * add-class-modal.tsx, which no longer has a Homeroom Teacher field). A
 * class's period-1 assignment can differ by day of week (and, in per-day
 * mode, "period 1" is itself a different slot def per day), so this
 * resolves ties by "most recent assignment wins" (highest `updatedAt`
 * among the class's remaining period-1 slots across every day) — simple,
 * and in practice schools use the same teacher every day for period 1, so
 * this stays correct without needing to special-case a single "canonical"
 * day. Falls back to `null` (no homeroom teacher) once no period-1 slot
 * remains at all.
 */
async function syncHomeroomTeacher(tx, classSectionId, versionId) {
  const firstPeriodDefIds = await getFirstPeriodSlotDefIds(tx, versionId);
  if (firstPeriodDefIds.length === 0) return;
  const survivor = await tx.timetableSlot.findFirst({
    where: { classSectionId, versionId, periodSlotDefId: { in: firstPeriodDefIds } },
    orderBy: { updatedAt: "desc" },
  });
  await tx.classSection.update({ where: { id: classSectionId }, data: { teacherId: survivor?.teacherId ?? null } });
}

/**
 * Assigns (or reassigns) a class+day+period slot to a subject and
 * teacher. Pre-checks for a teacher double-booked in the same version,
 * day, and period across a *different* class — giving a clear 409 message
 * before ever touching the database — with the schema's own unique
 * constraints as the final, unbypassable guarantee (PROJECT_RULES.md §12:
 * "Prevent conflicting timetable assignments unless the business rules
 * explicitly allow them").
 */
async function assignSlot(input, actorUserId, req, campusScope) {
  const [classSection, subject, teacher] = await Promise.all([
    prisma.classSection.findUnique({ where: { id: input.classSectionId }, include: { grade: true } }),
    prisma.subject.findUnique({ where: { id: input.subjectId } }),
    prisma.teacher.findUnique({ where: { id: input.teacherId } }),
  ]);
  if (!classSection) throw AppError.badRequest("Selected class does not exist.");
  if (!subject) throw AppError.badRequest("Selected subject does not exist.");
  if (!teacher) throw AppError.badRequest("Selected teacher does not exist.");
  if (teacher.status !== "ACTIVE") throw AppError.badRequest("Selected teacher is not active.");
  // A campus-scoped caller may only assign into their own campus's
  // classes — the class/teacher pickers are client-side and the route's
  // permission gate has no notion of campus. 404-style silence (don't
  // confirm another campus's class exists) is unnecessary here: the 400
  // list errors above already reveal existence by id, so stay consistent
  // with them.
  if (campusScope && classSection.campusId !== campusScope) {
    throw AppError.badRequest("Selected class does not exist.");
  }

  // The teacher must belong to the class's own campus — the picker used to
  // list every campus's staff, so a cross-campus assignment silently filed
  // one campus's teacher (and, via syncHomeroomTeacher, their homeroom)
  // into another campus's class.
  if (teacher.campusId !== classSection.campusId) {
    throw AppError.badRequest(`${teacher.name} belongs to a different campus than this class. Pick a teacher from the class's own campus.`);
  }

  const conflicting = await prisma.timetableSlot.findFirst({
    where: {
      versionId: input.versionId,
      dayOfWeek: input.dayOfWeek,
      periodSlotDefId: input.periodSlotDefId,
      teacherId: input.teacherId,
      classSectionId: { not: input.classSectionId },
    },
    include: { classSection: { include: { grade: true } } },
  });
  if (conflicting) {
    throw AppError.conflict(
      `${teacher.name} is already teaching ${conflicting.classSection.grade.name}, Section ${conflicting.classSection.section} during this period.`,
    );
  }

  // A class shouldn't have the same subject twice across its whole weekly
  // schedule — same conflict shape as the teacher double-booking check
  // above. Excludes the exact slot being re-saved (same day+period) so
  // editing an existing slot's teacher isn't mistaken for a duplicate.
  const duplicateSubject = await prisma.timetableSlot.findFirst({
    where: {
      versionId: input.versionId,
      classSectionId: input.classSectionId,
      subjectId: input.subjectId,
      NOT: { dayOfWeek: input.dayOfWeek, periodSlotDefId: input.periodSlotDefId },
    },
  });
  if (duplicateSubject) {
    throw AppError.conflict(`${subject.name} is already assigned to ${classSection.grade.name}, Section ${classSection.section} in this schedule.`);
  }

  const firstPeriod = await getFirstPeriodSlotDef(input.versionId, input.dayOfWeek);
  const isFirstPeriod = firstPeriod?.id === input.periodSlotDefId;

  const slot = await prisma.$transaction(async (tx) => {
    const upserted = await tx.timetableSlot.upsert({
      where: {
        versionId_dayOfWeek_periodSlotDefId_classSectionId: {
          versionId: input.versionId,
          dayOfWeek: input.dayOfWeek,
          periodSlotDefId: input.periodSlotDefId,
          classSectionId: input.classSectionId,
        },
      },
      create: { ...input, createdByUserId: actorUserId },
      update: { subjectId: input.subjectId, teacherId: input.teacherId },
      include: slotInclude,
    });
    if (isFirstPeriod) await syncHomeroomTeacher(tx, input.classSectionId, input.versionId);
    return upserted;
  });

  await writeAuditLog({ actorUserId, action: "ASSIGN_TIMETABLE_SLOT", entityType: "TimetableSlot", entityId: slot.id, afterData: input, req });
  return serializeSlot(slot);
}

async function deleteSlot(id, actorUserId, req, campusScope) {
  const existing = await prisma.timetableSlot.findUnique({ where: { id }, include: { classSection: { select: { campusId: true } } } });
  if (!existing) throw AppError.notFound("Timetable slot not found.");
  // A campus-scoped caller can't remove another campus's assignment —
  // the slot's campus is its class section's campus.
  assertInCampusScope(existing.classSection, campusScope, "Timetable slot");

  const firstPeriod = await getFirstPeriodSlotDef(existing.versionId, existing.dayOfWeek);
  const isFirstPeriod = firstPeriod?.id === existing.periodSlotDefId;

  await prisma.$transaction(async (tx) => {
    await tx.timetableSlot.delete({ where: { id } });
    if (isFirstPeriod) await syncHomeroomTeacher(tx, existing.classSectionId, existing.versionId);
  });

  await writeAuditLog({ actorUserId, action: "DELETE_TIMETABLE_SLOT", entityType: "TimetableSlot", entityId: id, req });
}

module.exports = {
  getWorkingDays,
  updateWorkingDays,
  listPeriodScheduleVersions,
  createPeriodScheduleVersion,
  updatePeriodScheduleVersion,
  getClassTimetable,
  getTeacherTimetable,
  assignSlot,
  deleteSlot,
};
