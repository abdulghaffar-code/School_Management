const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { writeAuditLog } = require("./audit.service");

const gradeInclude = {
  feeHeads: { orderBy: { sortOrder: "asc" } },
  gradeSubjects: { include: { subject: true }, orderBy: { sortOrder: "asc" } },
};

function serializeGrade(grade) {
  return {
    id: grade.id,
    grade: grade.name,
    shortCode: grade.shortCode,
    displayOrder: grade.displayOrder,
    subjects: grade.gradeSubjects.map((gs) => ({ id: gs.subject.id, name: gs.subject.name, icon: gs.subject.icon })),
    feeStructure: grade.feeHeads.map((h) => ({ id: h.id, label: h.label, amount: Number(h.amount) })),
  };
}

/** Finds an existing Subject by name (case-sensitive, matching the unique
 * constraint) or creates it — avoids duplicate subject rows across grades. */
async function findOrCreateSubject(tx, { name, icon }) {
  const existing = await tx.subject.findUnique({ where: { name } });
  if (existing) return existing;
  return tx.subject.create({ data: { name, icon } });
}

async function listGrades() {
  const grades = await prisma.grade.findMany({ include: gradeInclude, orderBy: { displayOrder: "asc" } });
  return grades.map(serializeGrade);
}

async function getGradeById(id) {
  const grade = await prisma.grade.findUnique({ where: { id }, include: gradeInclude });
  if (!grade) throw AppError.notFound("Grade not found.");
  return serializeGrade(grade);
}

async function createGrade(input, actorUserId, req) {
  const grade = await prisma.$transaction(async (tx) => {
    const created = await tx.grade.create({
      data: { name: input.name, shortCode: input.shortCode, displayOrder: input.displayOrder },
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

  await writeAuditLog({ actorUserId, action: "CREATE_GRADE", entityType: "Grade", entityId: grade.id, afterData: input, req });
  return serializeGrade(grade);
}

/**
 * Fully replaces the grade's subjects/fee-heads lists when provided,
 * rather than diff-patching — matches the frontend's "edit this grade's
 * whole subject/fee panel" UX. Editing a grade's fee heads never
 * retroactively rewrites already-generated FeeInvoice rows, since those
 * snapshot their amounts at generation time (see fee.service.js, Phase 2).
 */
async function updateGrade(id, input, actorUserId, req) {
  const existing = await prisma.grade.findUnique({ where: { id }, include: gradeInclude });
  if (!existing) throw AppError.notFound("Grade not found.");

  const grade = await prisma.$transaction(async (tx) => {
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

module.exports = { listGrades, getGradeById, createGrade, updateGrade, getGradeTotalFee, serializeGrade };
