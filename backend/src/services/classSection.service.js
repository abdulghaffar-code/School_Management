const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { resolveCampusFilter, assertInCampusScope } = require("../utils/campusFilter");
const { writeAuditLog } = require("./audit.service");

const classSectionInclude = {
  grade: true,
  teacher: { select: { id: true, name: true } },
  _count: { select: { students: { where: { status: "ACTIVE" } } } },
};

function serializeClassSection(section) {
  return {
    id: section.id,
    grade: section.grade.name,
    gradeId: section.gradeId,
    section: section.section,
    subjectFocus: section.subjectFocus,
    campusId: section.campusId,
    teacherId: section.teacherId,
    teacherName: section.teacher?.name ?? "Unassigned",
    room: section.room,
    capacity: section.capacity,
    code: section.code,
    status: section.status,
    displayOrder: section.displayOrder,
    studentsEnrolled: section._count?.students ?? 0,
  };
}

async function listClassSections(query, campusScope) {
  const effectiveCampusId = resolveCampusFilter(campusScope, query.campusId);
  const where = {
    ...(effectiveCampusId ? { campusId: effectiveCampusId } : {}),
    ...(query.gradeId ? { gradeId: query.gradeId } : {}),
    // Defaults to ACTIVE-only — an archived class shouldn't silently
    // linger in every dropdown/roster that lists class sections. Pass
    // `status` explicitly to see a specific state.
    status: query.status ?? "ACTIVE",
  };
  const [rows, total] = await Promise.all([
    prisma.classSection.findMany({
      where,
      include: classSectionInclude,
      // The manual drag order set on the Classes page leads everywhere;
      // legacy/unsaved rows fall back to the old grade/section order.
      orderBy: query.sortBy ? { [query.sortBy]: query.sortDir } : [{ displayOrder: "asc" }, { grade: { displayOrder: "asc" } }, { section: "asc" }],
      ...toPrismaPage(query),
    }),
    prisma.classSection.count({ where }),
  ]);
  return { data: rows.map(serializeClassSection), meta: buildMeta(query, total) };
}

async function getClassSectionById(id, campusScope) {
  const section = await prisma.classSection.findUnique({ where: { id }, include: classSectionInclude });
  if (!section) throw AppError.notFound("Class section not found.");
  // A campus-scoped caller must never pull another campus's class by
  // editing the URL id — every LIST endpoint is already scoped; the
  // by-id endpoint was not. 404, not 403 — don't confirm existence.
  assertInCampusScope(section, campusScope, "Class section");
  return serializeClassSection(section);
}

/**
 * teacherId is deliberately absent from both the create and update inputs
 * below — the homeroom teacher is derived, not manually chosen (see
 * timetable.service.js's syncHomeroomTeacher, which is the one and only
 * writer of ClassSection.teacherId, driven by whoever teaches period 1).
 * A new class section is created with no homeroom teacher until its
 * timetable is set up.
 */
async function createClassSection(input, actorUserId, req, campusScope) {
  // Grades are campus-scoped, so the chosen grade must already belong to
  // the target campus — a class can never be filed under another campus's
  // grade configuration. Check campus scope first so the error message
  // matches whichever constraint the caller actually broke.
  if (campusScope && input.campusId !== campusScope) {
    throw AppError.forbidden("You cannot create a class in a different campus than your own.");
  }

  // Inline grade creation: the Add-Class modal sends newGrade (instead of
  // gradeId) so grade + section are born in ONE request and ONE
  // transaction, rather than two sequential HTTP round trips — the old
  // two-request dance is what made adding a class feel so slow. Same
  // short-code collision bumping as grade.service.js's createGrade.
  let gradeId = input.gradeId;
  let gradeShortCode;
  if (input.newGrade) {
    const [nameClash, takenCodes] = await Promise.all([
      prisma.grade.findFirst({
        where: { campusId: input.campusId, name: { equals: input.newGrade.name, mode: "insensitive" } },
      }),
      prisma.grade.findMany({ where: { campusId: input.campusId }, select: { shortCode: true, deletedAt: true } }),
    ]);
    if (nameClash && !nameClash.deletedAt) throw AppError.conflict(`This campus already has a class named "${nameClash.name}". Pick a different name.`);
    if (nameClash && nameClash.deletedAt) {
      // Re-adding a class that sits in the Trash revives it — the name
      // can't be recreated anyway (campus-unique), and this matches the
      // admin's intent: they're bringing the class back by adding it.
      await prisma.grade.update({ where: { id: nameClash.id }, data: { deletedAt: null } });
      gradeId = nameClash.id;
      gradeShortCode = nameClash.shortCode;
    }

    const taken = new Set(takenCodes.map((g) => g.shortCode));
    let shortCode = input.newGrade.shortCode;
    let suffix = 2;
    while (taken.has(shortCode)) {
      shortCode = `${input.newGrade.shortCode}-${suffix}`;
      suffix += 1;
    }
    gradeShortCode = shortCode;
  } else {
    const grade = await prisma.grade.findUnique({ where: { id: input.gradeId } });
    if (!grade) throw AppError.badRequest("Selected grade does not exist.");
    if (grade.campusId !== input.campusId) {
      throw AppError.badRequest("The selected grade belongs to a different campus. Pick or create the grade under this campus.");
    }
    if (grade.deletedAt) {
      throw AppError.badRequest(`"${grade.name}" is in the Trash — restore it from Settings → Trash before adding a class to it.`);
    }
    gradeShortCode = grade.shortCode;
  }

  const section = await prisma.$transaction(async (tx) => {
    if (input.newGrade) {
      const createdGrade = await tx.grade.create({
        data: {
          campusId: input.campusId,
          name: input.newGrade.name,
          shortCode: gradeShortCode,
          displayOrder: input.newGrade.displayOrder ?? 0,
        },
      });
      gradeId = createdGrade.id;
    }

    // New sections sort after every existing one on their campus (legacy
    // rows were backfilled 0..n, so this keeps "new at the end" stable).
    const maxOrder = await tx.classSection.aggregate({
      _max: { displayOrder: true },
      where: { campusId: input.campusId },
    });

    return tx.classSection.create({
      data: {
        gradeId,
        campusId: input.campusId,
        section: input.section,
        subjectFocus: input.subjectFocus,
        room: input.room,
        capacity: input.capacity,
        code: gradeShortCode,
        displayOrder: (maxOrder._max.displayOrder ?? -1) + 1,
      },
      include: classSectionInclude,
    });
  });

  await writeAuditLog({ actorUserId, action: "CREATE_CLASS_SECTION", entityType: "ClassSection", entityId: section.id, afterData: input, req });
  return serializeClassSection(section);
}

async function updateClassSection(id, input, actorUserId, req, campusScope) {
  const existing = await prisma.classSection.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Class section not found.");
  // A rename/edit is a by-id write — a campus-scoped caller can't edit
  // another campus's class. 404-style, same as getClassSectionById.
  assertInCampusScope(existing, campusScope, "Class section");

  const section = await prisma.classSection.update({
    where: { id },
    data: {
      section: input.section,
      subjectFocus: input.subjectFocus,
      room: input.room,
      capacity: input.capacity,
    },
    include: classSectionInclude,
  });

  await writeAuditLog({ actorUserId, action: "UPDATE_CLASS_SECTION", entityType: "ClassSection", entityId: id, beforeData: existing, afterData: input, req });
  return serializeClassSection(section);
}

/**
 * Genuinely, irreversibly deletes a class section — Super-Admin-only
 * (mirrors student/campus permanent-delete precedent). Everything pointing
 * at the class is cleaned up in one transaction, because none of the
 * relevant FKs cascade: Student.classSectionId, StudentAttendance
 * .classSectionId, and TimetableSlot.classSectionId are all required.
 * Students of ANY status go with it (active, suspended/archived,
 * graduated), each through the exact cleanup the Students page's permanent
 * delete performs — suspending a student never detaches them from their
 * class (their Restore depends on the pointer), so "suspend, then delete
 * the class" is the normal path this exists to support.
 */
async function permanentlyDeleteClassSection(id, actorUser, req, campusScope, opts = {}) {
  if (actorUser.role.shortCode !== "super_admin") {
    throw AppError.forbidden("Only a Super Admin can permanently delete a class section.");
  }

  const existing = await prisma.classSection.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Class section not found.");
  // Super-Admin-only doesn't exempt a campus-scoped admin from their own
  // campus boundary — they still can't delete another campus's class.
  assertInCampusScope(existing, campusScope, "Class section");  const students = await prisma.student.findMany({
    where: { classSectionId: id },
    select: { id: true, name: true, campusId: true },
    orderBy: { name: "asc" },
  });

  await prisma.$transaction(async (tx) => {
    // Timetable slots first — they don't cascade, and the section delete
    // at the end would FK-fail with any left behind.
    await tx.timetableSlot.deleteMany({ where: { classSectionId: id } });

    for (const student of students) {
      const [transactions, invoices] = await Promise.all([
        tx.feeTransaction.findMany({ where: { studentId: student.id }, select: { id: true } }),
        tx.feeInvoice.findMany({ where: { studentId: student.id }, select: { id: true } }),
      ]);
      const transactionIds = transactions.map((t) => t.id);
      const invoiceIds = invoices.map((i) => i.id);

      // Detach (never delete) rows that reference the student only in
      // passing — identical to permanentlyDeleteStudent.
      await tx.activityLogEntry.updateMany({ where: { relatedStudentId: student.id }, data: { relatedStudentId: null } });
      if (transactionIds.length > 0) {
        await tx.activityLogEntry.updateMany({ where: { relatedTransactionId: { in: transactionIds } }, data: { relatedTransactionId: null } });
      }
      await tx.file.updateMany({ where: { relatedStudentId: student.id }, data: { relatedStudentId: null } });
      await tx.contactMessage.updateMany({ where: { aboutStudentId: student.id }, data: { aboutStudentId: null } });

      // FeeInvoicePayment is the one join table with no cascade defined on
      // either side — must be cleared explicitly before its parents go.
      if (transactionIds.length > 0 || invoiceIds.length > 0) {
        await tx.feeInvoicePayment.deleteMany({
          where: { OR: [{ transactionId: { in: transactionIds } }, { invoiceId: { in: invoiceIds } }] },
        });
      }

      await tx.feeTransaction.deleteMany({ where: { studentId: student.id } }); // FeeTransactionItem cascades
      await tx.feeInvoice.deleteMany({ where: { studentId: student.id } }); // FeeInvoiceItem cascades
      await tx.studentAttendance.deleteMany({ where: { studentId: student.id } });
      await tx.student.delete({ where: { id: student.id } }); // StudentFeeOverrideHead cascades
    }

    // Attendance rows can outlive their student's membership (a campus
    // transfer leaves them pointing at the old class), so sweep whatever
    // still references this section before it goes.
    await tx.studentAttendance.deleteMany({ where: { classSectionId: id } });

    await tx.classSection.delete({ where: { id } });
  });

  // The class configuration itself: with no sections of any kind left the
  // grade row goes too; with only archived sections remaining it is
  // soft-deleted into Settings → Trash instead of lingering as an orphan
  // in Subjects & Fee and every other picker. Skipped when the caller is
  // permanentlyDeleteGrade itself, which owns the grade's fate (skipping
  // here avoids the cleanup re-entering the grade delete mid-loop).
  if (!opts.skipGradeCleanup) {
    await cleanupGradeAfterSectionRemoval(existing.gradeId, actorUser, req, campusScope);
  }

  for (const student of students) {
    await writeAuditLog({
      actorUserId: actorUser.id,
      action: "PERMANENTLY_DELETE_STUDENT",
      entityType: "Student",
      entityId: student.id,
      beforeData: { name: student.name, campusId: student.campusId, deletedWithClassSectionId: id },
      req,
    });
  }
  await writeAuditLog({
    actorUserId: actorUser.id,
    action: "PERMANENTLY_DELETE_CLASS_SECTION",
    entityType: "ClassSection",
    entityId: id,
    beforeData: { grade: existing.gradeId, section: existing.section, campusId: existing.campusId, studentsRemoved: students.map((s) => s.name) },
    req,
  });
}

/** Persists the Classes page's drag-and-drop order campus-wide: every id
 * gets its position as displayOrder. The ordering is per-campus data, so
 * every user sees the same sequence in every class list and picker. */
async function reorderClassSections(orderedIds, actorUserId, req, campusScope) {
  const ids = [...new Set(orderedIds)];
  const owned = await prisma.classSection.findMany({
    where: { id: { in: ids }, ...(campusScope ? { campusId: campusScope } : {}) },
    select: { id: true },
  });
  if (owned.length !== ids.length) {
    throw AppError.badRequest("One or more classes don't exist in your campus — nothing was reordered.");
  }

  await prisma.$transaction(async (tx) => {
    for (const [index, id] of ids.entries()) {
      await tx.classSection.update({ where: { id }, data: { displayOrder: index } });
    }
  });

  await writeAuditLog({ actorUserId, action: "REORDER_CLASS_SECTIONS", entityType: "ClassSection", entityId: null, afterData: { orderedIds: ids }, req });
}

/** After a section leaves the ACTIVE pool (deleted permanently, or
 * archived), its grade needs follow-up so the class configuration never
 * lingers as an orphan in Subjects & Fee and every other picker:
 *  - no sections of ANY kind left → the grade row itself is permanently
 *    deleted (nothing remains to restore);
 *  - only archived sections left → the grade is soft-deleted into
 *    Settings → Trash (restorable alongside its archived sections).
 * Deleting the last section through the Classes page is Super-Admin-only
 * (checked inside permanentlyDeleteClassSection), so the destructive
 * branch can only ever be reached by a Super Admin. */
async function cleanupGradeAfterSectionRemoval(gradeId, actorUser, req, campusScope) {
  if (!gradeId) return;
  const gradeService = require("./grade.service");
  const grade = await prisma.grade.findUnique({
    where: { id: gradeId },
    include: { _count: { select: { classSections: true } } },
  });
  if (!grade) return;
  if (grade._count.classSections === 0) {
    await gradeService.permanentlyDeleteGrade(gradeId, actorUser, req, campusScope);
    return;
  }
  if (!grade.deletedAt) {
    const activeCount = await prisma.classSection.count({ where: { gradeId, status: "ACTIVE" } });
    if (activeCount === 0) await gradeService.trashGrade(gradeId, actorUser.id, req, campusScope);
  }
}

/** Archive (temporary, reversible "delete") — hides the class from ordinary
 * lists/dropdowns without erasing anything. Unlike the permanent delete
 * above, allowed even with students still enrolled: archiving isn't
 * destructive, so there's nothing to protect against. Archiving a grade's
 * last ACTIVE section also moves the grade itself into the Trash, so the
 * class disappears everywhere at once and comes back from Settings →
 * Trash (or by restoring a section) rather than haunting pickers. */
async function archiveClassSection(id, actorUserId, req, campusScope) {
  const existing = await prisma.classSection.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Class section not found.");
  assertInCampusScope(existing, campusScope, "Class section");

  const section = await prisma.classSection.update({
    where: { id },
    data: { status: existing.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE" },
    include: classSectionInclude,
  });

  if (section.status === "ARCHIVED") {
    await cleanupGradeAfterSectionRemoval(existing.gradeId, { id: actorUserId }, req, campusScope);
  } else {
    // Restoring a section under a trashed grade would produce an active
    // class that's still invisible everywhere (listGrades filters the
    // trash) — pull the grade back out of the Trash with it.
    const gradeService = require("./grade.service");
    const grade = await prisma.grade.findUnique({ where: { id: existing.gradeId }, select: { deletedAt: true } });
    if (grade?.deletedAt) await gradeService.restoreGrade(existing.gradeId, actorUserId, req, campusScope);
  }

  await writeAuditLog({
    actorUserId,
    action: section.status === "ARCHIVED" ? "ARCHIVE_CLASS_SECTION" : "RESTORE_CLASS_SECTION",
    entityType: "ClassSection",
    entityId: id,
    beforeData: { status: existing.status },
    afterData: { status: section.status },
    req,
  });

  return serializeClassSection(section);
}

module.exports = {
  listClassSections,
  getClassSectionById,
  createClassSection,
  updateClassSection,
  reorderClassSections,
  permanentlyDeleteClassSection,
  archiveClassSection,
  serializeClassSection,
};
