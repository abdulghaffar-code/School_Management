const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { resolveCampusFilter, assertInCampusScope } = require("../utils/campusFilter");
const { writeAuditLog } = require("./audit.service");

const gradeInclude = {
  feeHeads: { orderBy: { sortOrder: "asc" } },
  gradeSubjects: { include: { subject: true }, orderBy: { sortOrder: "asc" } },
};

function serializeGrade(grade) {
  return {
    id: grade.id,
    campusId: grade.campusId,
    grade: grade.name,
    shortCode: grade.shortCode,
    displayOrder: grade.displayOrder,
    subjects: grade.gradeSubjects.map((gs) => ({ id: gs.subject.id, name: gs.subject.name, icon: gs.subject.icon })),
    feeStructure: grade.feeHeads.map((h) => ({ id: h.id, label: h.label, amount: Number(h.amount) })),
  };
}

/** Finds an existing Subject by name (case-sensitive, matching the unique
 * constraint) or creates it — avoids duplicate subject rows across grades.
 * An existing row's icon is synced too: Subject rows are shared by every
 * grade that teaches the subject, and without this an icon edit on an
 * already-existing subject silently never took effect (the icon was only
 * ever written at creation time). */
async function findOrCreateSubject(tx, { name, icon }) {
  const existing = await tx.subject.findUnique({ where: { name } });
  if (existing) {
    if (icon && existing.icon !== icon) {
      return tx.subject.update({ where: { id: existing.id }, data: { icon } });
    }
    return existing;
  }
  return tx.subject.create({ data: { name, icon } });
}

/** Grades are campus-scoped (each campus owns its own class list,
 * subjects, and fees), so a campus-scoped caller always sees their own
 * campus's list, and a cross-campus caller sees exactly the one campus
 * they picked from the Topbar switcher (or every campus when none is
 * picked). A scoped caller passing ?campusId= can never widen the result —
 * resolveCampusFilter guarantees that. Trashed (soft-deleted) grades are
 * excluded — every picker/list site-wide consumes this endpoint, so a
 * deleted class disappears everywhere at once; the Trash page uses the
 * dedicated listTrashedGrades below. */
async function listGrades(campusScope, queryCampusId) {
  const campusId = resolveCampusFilter(campusScope, queryCampusId);
  const grades = await prisma.grade.findMany({
    where: { deletedAt: null, ...(campusId ? { campusId } : {}) },
    include: gradeInclude,
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
  });
  return grades.map(serializeGrade);
}

/** Settings → Trash: every soft-deleted grade for the campus, oldest
 * deletion first, with its live section count so the UI can warn before
 * permanently deleting a grade that still has active sections. */
async function listTrashedGrades(campusScope, queryCampusId) {
  const campusId = resolveCampusFilter(campusScope, queryCampusId);
  const grades = await prisma.grade.findMany({
    where: { deletedAt: { not: null }, ...(campusId ? { campusId } : {}) },
    include: {
      ...gradeInclude,
      _count: { select: { classSections: { where: { status: "ACTIVE" } } } },
    },
    orderBy: { deletedAt: "asc" },
  });
  return grades.map((grade) => ({
    ...serializeGrade(grade),
    deletedAt: grade.deletedAt,
    activeSectionCount: grade._count.classSections,
  }));
}

async function getGradeById(id, campusScope) {
  const grade = await prisma.grade.findUnique({ where: { id }, include: gradeInclude });
  if (!grade) throw AppError.notFound("Grade not found.");
  assertInCampusScope(grade, campusScope, "Grade");
  return serializeGrade(grade);
}

async function createGrade(input, actorUserId, req, campusScope) {
  // A campus-scoped caller can only create grades inside their own campus;
  // a cross-campus caller names the campus explicitly in the payload.
  const campusId = campusScope || input.campusId;
  if (!campusId) throw AppError.badRequest("A campus is required to create a class.");

  const campus = await prisma.campus.findUnique({ where: { id: campusId } });
  if (!campus) throw AppError.badRequest("Selected campus does not exist.");

  const grade = await prisma.$transaction(async (tx) => {
    const clash = await tx.grade.findFirst({ where: { campusId, name: { equals: input.name, mode: "insensitive" } } });
    if (clash && !clash.deletedAt) throw AppError.conflict(`This campus already has a class named "${clash.name}". Pick a different name.`);
    // A trashed grade with the same name doesn't block creation — but a
    // new grade can't reuse its (unique-per-campus) name/shortCode either,
    // so the fresh row gets suffixed codes. Restoring the old grade later
    // still works: it keeps its original name row intact.
    if (clash) input = { ...input, shortCode: `${input.shortCode}-new` };

    // The frontend derives the short code, but it can only see the grades
    // already loaded in its list — a stale list (or a concurrent creation)
    // would hand us a colliding code. Rather than rejecting the whole
    // create over a machine-generated suffix the user never typed, bump it
    // (-2, -3, …) until unique within the campus, mirroring
    // bulkImport.service.js's deriveGradeShortCode. The name-clash check
    // above stays a hard error — a duplicated NAME is always a user mistake.
    const takenCodes = new Set((await tx.grade.findMany({ where: { campusId }, select: { shortCode: true } })).map((g) => g.shortCode));
    if (takenCodes.has(input.shortCode)) {
      // The suffixed code above can itself collide with a live grade's
      // code — run the standard bump loop on whatever we settled on.
      let suffix = 2;
      let candidate = input.shortCode;
      while (takenCodes.has(candidate)) {
        candidate = `${input.shortCode}-${suffix}`;
        suffix += 1;
      }
      input = { ...input, shortCode: candidate };
    }
    let shortCode = input.shortCode;
    let suffix = 2;
    while (takenCodes.has(shortCode)) {
      shortCode = `${input.shortCode}-${suffix}`;
      suffix += 1;
    }

    const created = await tx.grade.create({
      data: { campusId, name: input.name, shortCode, displayOrder: input.displayOrder },
    });

    for (const [index, head] of input.feeHeads.entries()) {
      await tx.gradeFeeHead.create({ data: { gradeId: created.id, label: head.label, amount: head.amount, sortOrder: index } });
    }
    for (const [index, subjectRef] of input.subjects.entries()) {
      const subject = await findOrCreateSubject(tx, subjectRef);
      await tx.gradeSubject.create({ data: { gradeId: created.id, subjectId: subject.id, sortOrder: index } });
    }

    return tx.grade.findUnique({ where: { id: created.id }, include: gradeInclude });
  });

  await writeAuditLog({ actorUserId, action: "CREATE_GRADE", entityType: "Grade", entityId: grade.id, afterData: { ...input, campusId }, req });
  return serializeGrade(grade);
}

/**
 * Fully replaces the grade's subjects/fee-heads lists when provided,
 * rather than diff-patching — matches the frontend's "edit this grade's
 * whole subject/fee panel" UX. Editing a grade's fee heads never
 * retroactively rewrites already-generated FeeInvoice rows, since those
 * snapshot their amounts at generation time (see fee.service.js, Phase 2).
 */
async function updateGrade(id, input, actorUserId, req, campusScope) {
  const existing = await prisma.grade.findUnique({ where: { id }, include: gradeInclude });
  if (!existing) throw AppError.notFound("Grade not found.");
  // A rename/fee edit is a by-id write — a campus-scoped caller can't edit
  // another campus's grade configuration. 404-style, same as getGradeById.
  assertInCampusScope(existing, campusScope, "Grade");

  const grade = await prisma.$transaction(async (tx) => {
    if (input.name && input.name !== existing.name) {
      const clash = await tx.grade.findFirst({
        where: { campusId: existing.campusId, name: { equals: input.name, mode: "insensitive" }, id: { not: id } },
      });
      if (clash) throw AppError.conflict(`This campus already has a class named "${clash.name}". Pick a different name.`);
    }

    await tx.grade.update({
      where: { id },
      data: { name: input.name, displayOrder: input.displayOrder },
    });

    if (input.feeHeads) {
      await tx.gradeFeeHead.deleteMany({ where: { gradeId: id } });
      for (const [index, head] of input.feeHeads.entries()) {
        await tx.gradeFeeHead.create({ data: { gradeId: id, label: head.label, amount: head.amount, sortOrder: index } });
      }
    }

    if (input.subjects) {
      await tx.gradeSubject.deleteMany({ where: { gradeId: id } });
      for (const [index, subjectRef] of input.subjects.entries()) {
        const subject = await findOrCreateSubject(tx, subjectRef);
        await tx.gradeSubject.create({ data: { gradeId: id, subjectId: subject.id, sortOrder: index } });
      }
    }

    return tx.grade.findUnique({ where: { id }, include: gradeInclude });
  });

  await writeAuditLog({ actorUserId, action: "UPDATE_GRADE", entityType: "Grade", entityId: id, beforeData: serializeGrade(existing), afterData: input, req });
  return serializeGrade(grade);
}

/** Sum of a grade's configured fee heads — the fallback used when a
 * student has no per-student fee override (see fee.service.js, Phase 2). */
async function getGradeTotalFee(gradeId) {
  const heads = await prisma.gradeFeeHead.findMany({ where: { gradeId } });
  return heads.reduce((sum, h) => sum + Number(h.amount), 0);
}

/** Trash (soft delete) — the grade and its subjects/fee configuration
 * stay in the database but vanish from every list and picker site-wide
 * (listGrades filters deletedAt). Restorable until permanently deleted.
 * Allowed with active sections: nothing is destroyed, they just become
 * unreachable through the filtered lists until the grade is restored. */
async function trashGrade(id, actorUserId, req, campusScope) {
  const existing = await prisma.grade.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Grade not found.");
  assertInCampusScope(existing, campusScope, "Grade");
  if (existing.deletedAt) throw AppError.badRequest("This class is already in the Trash.");

  const grade = await prisma.grade.update({ where: { id }, data: { deletedAt: new Date() } });
  await writeAuditLog({ actorUserId, action: "TRASH_GRADE", entityType: "Grade", entityId: id, beforeData: { name: existing.name }, afterData: { deletedAt: grade.deletedAt }, req });
  return serializeGrade({ ...grade, feeHeads: [], gradeSubjects: [] });
}

/** Reverse of trashGrade — puts the class back into every picker/list. */
async function restoreGrade(id, actorUserId, req, campusScope) {
  const existing = await prisma.grade.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Grade not found.");
  assertInCampusScope(existing, campusScope, "Grade");
  if (!existing.deletedAt) throw AppError.badRequest("This class is not in the Trash.");

  await prisma.grade.update({ where: { id }, data: { deletedAt: null } });
  await writeAuditLog({ actorUserId, action: "RESTORE_GRADE", entityType: "Grade", entityId: id, beforeData: { deletedAt: existing.deletedAt }, afterData: { deletedAt: null }, req });
}

/** Irreversible: removes the grade together with every class section
 * still pointing at it and, through the same cascade the Classes page's
 * permanent delete performs, each of those sections' students with all
 * their fee/attendance history. Reused by permanentlyDeleteClassSection
 * so the last section's deletion and the grade row share one code path. */
async function permanentlyDeleteGrade(id, actorUser, req, campusScope) {
  const existing = await prisma.grade.findUnique({
    where: { id },
    include: { classSections: { select: { id: true } } },
  });
  if (!existing) throw AppError.notFound("Grade not found.");
  assertInCampusScope(existing, campusScope, "Grade");

  const classSectionService = require("./classSection.service");
  for (const section of existing.classSections) {
    // Each section's delete carries its own super-admin check; the guard
    // below short-circuits before any of that runs when the caller isn't
    // one, so sections are never half-deleted by a lesser role.
    // skipGradeCleanup: this function owns the grade's fate — letting the
    // cleanup also delete the grade would re-enter this very function on
    // the last section.
    await classSectionService.permanentlyDeleteClassSection(section.id, actorUser, req, campusScope, { skipGradeCleanup: true });
  }

  await prisma.grade.delete({ where: { id } }); // GradeFeeHead/GradeSubject cascade
  await writeAuditLog({
    actorUserId: actorUser.id,
    action: "PERMANENTLY_DELETE_GRADE",
    entityType: "Grade",
    entityId: id,
    beforeData: { name: existing.name, campusId: existing.campusId, sectionsRemoved: existing.classSections.length },
    req,
  });
}

module.exports = { listGrades, listTrashedGrades, getGradeById, createGrade, updateGrade, getGradeTotalFee, trashGrade, restoreGrade, permanentlyDeleteGrade, serializeGrade };
