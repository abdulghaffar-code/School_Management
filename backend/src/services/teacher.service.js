const { prisma } = require("../config/prisma");
const { env } = require("../config/env");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { resolveCampusFilter, assertInCampusScope } = require("../utils/campusFilter");
const { generateTeacherEmployeeId } = require("./idGenerator.service");
const { hashPassword, generateTempPassword } = require("../utils/password");
const { writeAuditLog } = require("./audit.service");
const { logActivity } = require("./activity.service");
const mailerService = require("./mailer.service");
const authService = require("./auth.service");
const { assertCanAssignRole } = require("./roleAssignment.service");

const teacherInclude = {
  department: { select: { id: true, name: true } },
  subjects: { include: { subject: true } },
  user: { select: { id: true, roleId: true } },
};

function serializeTeacher(teacher) {
  return {
    id: teacher.id,
    employeeId: teacher.employeeId,
    name: teacher.name,
    gender: teacher.gender,
    departmentId: teacher.departmentId,
    department: teacher.department?.name,
    joiningDate: teacher.joiningDate,
    contact: teacher.teacherContact,
    email: teacher.teacherEmail,
    campusId: teacher.campusId,
    status: teacher.status,
    salaryStatus: teacher.salaryStatus,
    salaryAmount: Number(teacher.salaryAmount),
    subjects: teacher.subjects.map((ts) => ts.subject.name),
    photoSeed: teacher.photoSeed,
    roleId: teacher.user?.roleId ?? null,
    userId: teacher.user?.id ?? null,
  };
}

async function findOrCreateSubjectsByName(tx, names) {
  const subjectIds = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    let subject = await tx.subject.findUnique({ where: { name: trimmed } });
    if (!subject) subject = await tx.subject.create({ data: { name: trimmed, icon: "book" } });
    subjectIds.push(subject.id);
  }
  return subjectIds;
}

async function listTeachers(query, campusScope) {
  const effectiveCampusId = resolveCampusFilter(campusScope, query.campusId);
  const where = {
    ...(effectiveCampusId ? { campusId: effectiveCampusId } : {}),
    ...(query.departmentId ? { departmentId: query.departmentId } : {}),
    status: query.status ?? { not: "ARCHIVED" },
    ...(query.search ? { name: { contains: query.search, mode: "insensitive" } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.teacher.findMany({
      where,
      include: teacherInclude,
      orderBy: query.sortBy ? { [query.sortBy]: query.sortDir } : { createdAt: "desc" },
      ...toPrismaPage(query),
    }),
    prisma.teacher.count({ where }),
  ]);
  return { data: rows.map(serializeTeacher), meta: buildMeta(query, total) };
}

async function getTeacherById(id, campusScope) {
  const teacher = await prisma.teacher.findUnique({ where: { id }, include: teacherInclude });
  if (!teacher) throw AppError.notFound("Teacher not found.");
  // 404, not 403 — don't confirm another campus's teacher exists.
  assertInCampusScope(teacher, campusScope, "Teacher");
  return serializeTeacher(teacher);
}

/**
 * Creates the teacher record, generating a collision-free employeeId
 * atomically, and — if a teacherEmail was provided — a real linked
 * onboarding User account with a securely (crypto-random) generated
 * temp password, bcrypt-hashed and returned to the caller exactly once.
 */
async function createTeacher(input, actorUserId, req) {
  if (input.teacherEmail) await assertCanAssignRole(req.user, input.roleId);
  const [department, campus, role] = await Promise.all([
    prisma.department.findUnique({ where: { id: input.departmentId } }),
    prisma.campus.findUnique({ where: { id: input.campusId } }),
    prisma.role.findUnique({ where: { id: input.roleId } }),
  ]);
  if (!department) throw AppError.badRequest("Selected department does not exist.");
  if (!campus) throw AppError.badRequest("Selected campus does not exist.");
  if (!role) throw AppError.badRequest("Selected role does not exist.");

  if (input.teacherEmail) {
    const existingUser = await prisma.user.findUnique({ where: { email: input.teacherEmail } });
    if (existingUser) throw AppError.conflict("An account already exists for this email address.");
  }

  let tempPassword = null;

  const teacher = await prisma.$transaction(async (tx) => {
    const employeeId = await generateTeacherEmployeeId(tx, {
      campusId: campus.id,
      campusSequenceNumber: campus.sequenceNumber,
      gender: input.gender,
      date: input.joiningDate ?? new Date(),
    });

    let userId = null;
    if (input.teacherEmail) {
      tempPassword = generateTempPassword();
      const user = await tx.user.create({
        data: {
          email: input.teacherEmail,
          phone: input.teacherContact || null,
          passwordHash: await hashPassword(tempPassword),
          roleId: input.roleId,
          campusId: campus.id,
          mustChangePassword: true,
        },
      });
      userId = user.id;
    }

    const created = await tx.teacher.create({
      data: {
        employeeId,
        name: input.name,
        gender: input.gender,
        departmentId: input.departmentId,
        campusId: campus.id,
        joiningDate: input.joiningDate ?? new Date(),
        teacherContact: input.teacherContact || "Not provided",
        teacherEmail: input.teacherEmail || "",
        userId,
        photoSeed: input.name,
        salaryAmount: input.salaryAmount,
      },
    });

    const subjectIds = await findOrCreateSubjectsByName(tx, input.subjects);
    for (const subjectId of subjectIds) {
      await tx.teacherSubject.create({ data: { teacherId: created.id, subjectId } });
    }

    return tx.teacher.findUnique({ where: { id: created.id }, include: teacherInclude });
  });

  await writeAuditLog({ actorUserId, action: "CREATE_TEACHER", entityType: "Teacher", entityId: teacher.id, afterData: { ...input, teacherEmail: input.teacherEmail ? "[provided]" : null }, req });
  await logActivity({
    title: "New Teacher Added",
    detail: `${teacher.name} has joined ${teacher.department.name}.`,
    icon: "user-check",
    actorUserId,
    campusId: teacher.campusId,
    relatedTeacherId: teacher.id,
  });

  const credentials = tempPassword
    ? [{ userId: teacher.user.id, label: "Teacher Login", email: input.teacherEmail, roleName: role.name, password: tempPassword }]
    : [];

  // After the transaction has committed, and deliberately NOT awaited — a
  // slow or unreachable SMTP server (common on free PaaS egress) must
  // never delay the API response the frontend is waiting on, on top of
  // never rolling back an already-successful account creation. Each
  // send is still wrapped so a rejected invite-token/email promise
  // doesn't surface as an unhandled rejection.
  for (const cred of credentials) {
    (async () => {
      try {
        const inviteToken = await authService.createLoginInviteToken(cred.userId);
        const loginUrl = `${env.FRONTEND_URL}/welcome?token=${inviteToken}`;
        await mailerService.sendWelcomeEmail({ to: cred.email, name: cred.label, roleName: cred.roleName, password: cred.password, loginUrl });
      } catch (err) {
        console.warn(`[mailer] Welcome email flow failed for ${cred.email}:`, err.message);
      }
    })();
  }

  return { teacher: serializeTeacher(teacher), credentials, emailAttempted: mailerService.isMailerConfigured() };
}

async function updateTeacher(id, input, actorUserId, req, campusScope) {
  const existing = await prisma.teacher.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Teacher not found.");
  assertInCampusScope(existing, campusScope, "Teacher");
  if (input.roleId && existing.userId) {
    const account = await prisma.user.findUnique({ where: { id: existing.userId } });
    await assertCanAssignRole(req.user, input.roleId, account.roleId);
  }

  // Campus edits go through here only for same-campus no-ops (the modal
  // always sends the current campus); an actual move is Transfer Campus's
  // job — it carries the ownership reassignment checks and updates the
  // linked User account's campusId, which silently skipping here would
  // desync.
  if (input.campusId && input.campusId !== existing.campusId) {
    throw AppError.badRequest("Use Transfer Campus to move a teacher between campuses.");
  }

  const teacher = await prisma.$transaction(async (tx) => {
    await tx.teacher.update({
      where: { id },
      data: {
        name: input.name,
        gender: input.gender,
        departmentId: input.departmentId,
        joiningDate: input.joiningDate,
        teacherContact: input.teacherContact,
        teacherEmail: input.teacherEmail,
        status: input.status,
        salaryAmount: input.salaryAmount,
      },
    });

    if (input.subjects) {
      await tx.teacherSubject.deleteMany({ where: { teacherId: id } });
      const subjectIds = await findOrCreateSubjectsByName(tx, input.subjects);
      for (const subjectId of subjectIds) {
        await tx.teacherSubject.create({ data: { teacherId: id, subjectId } });
      }
    }

    if (input.roleId && existing.userId) {
      await tx.user.update({ where: { id: existing.userId }, data: { roleId: input.roleId } });
    }

    return tx.teacher.findUnique({ where: { id }, include: teacherInclude });
  });

  await writeAuditLog({ actorUserId, action: "UPDATE_TEACHER", entityType: "Teacher", entityId: id, beforeData: existing, afterData: input, req });
  return serializeTeacher(teacher);
}

async function archiveTeacher(id, actorUserId, req, campusScope) {
  const existing = await prisma.teacher.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Teacher not found.");
  assertInCampusScope(existing, campusScope, "Teacher");

  const teacher = await prisma.teacher.update({
    where: { id },
    data: { status: "ARCHIVED", archivedAt: new Date() },
    include: teacherInclude,
  });

  if (existing.userId) {
    await prisma.user.update({ where: { id: existing.userId }, data: { status: "SUSPENDED", tokenVersion: { increment: 1 } } });
  }

  await writeAuditLog({ actorUserId, action: "ARCHIVE_TEACHER", entityType: "Teacher", entityId: id, req });
  return serializeTeacher(teacher);
}

/**
 * Moves a teacher to a different campus. Blocks on singular "ownership"
 * ties to their *current* campus — being that campus's principal, or a
 * class section's homeroom teacher there — since silently clearing those
 * would leave a campus/class without a leader and go unnoticed; the caller
 * must reassign those first. Their weekly TimetableSlot assignments in the
 * old campus are numerous, not singular ownership, so those are simply
 * removed as part of the transfer. Deliberately leaves employeeId and
 * status untouched, same rationale as transferStudentCampus. Also updates
 * their linked User account's campusId (if any) — that's what actually
 * scopes a non-cross-campus teacher's own data access via scopeCampus, so
 * skipping it would leave them still scoped to the campus they just left.
 */
async function transferTeacherCampus(id, { targetCampusId }, actorUser, req) {
  if (!actorUser.role.isCrossCampus) {
    throw AppError.forbidden("Only cross-campus roles can transfer a teacher to a different campus.");
  }

  const teacher = await prisma.teacher.findUnique({ where: { id } });
  if (!teacher) throw AppError.notFound("Teacher not found.");
  if (teacher.status !== "ACTIVE") throw AppError.badRequest("Only an active teacher can be transferred.");
  if (teacher.campusId === targetCampusId) throw AppError.badRequest("This teacher is already at that campus.");

  const targetCampus = await prisma.campus.findUnique({ where: { id: targetCampusId } });
  if (!targetCampus || targetCampus.status !== "ACTIVE") {
    throw AppError.badRequest("Selected campus does not exist or is not active.");
  }

  const [principalOf, homeroomSections] = await Promise.all([
    prisma.campus.findFirst({ where: { principalId: id, id: teacher.campusId } }),
    prisma.classSection.findMany({ where: { teacherId: id, campusId: teacher.campusId }, include: { grade: true } }),
  ]);
  if (principalOf) {
    throw AppError.conflict(`${teacher.name} is the principal of ${principalOf.name}. Assign a new principal there before transferring them.`);
  }
  if (homeroomSections.length > 0) {
    const names = homeroomSections.map((s) => `${s.grade.name}, Section ${s.section}`).join(", ");
    throw AppError.conflict(`${teacher.name} is the homeroom teacher for ${names}. Assign a new homeroom teacher there before transferring them.`);
  }

  const beforeData = { campusId: teacher.campusId };

  await prisma.$transaction(async (tx) => {
    await tx.timetableSlot.deleteMany({ where: { teacherId: id, classSection: { campusId: teacher.campusId } } });
    await tx.teacher.update({ where: { id }, data: { campusId: targetCampusId } });
    if (teacher.userId) {
      await tx.user.update({ where: { id: teacher.userId }, data: { campusId: targetCampusId } });
    }
  });

  await writeAuditLog({
    actorUserId: actorUser.id,
    action: "TRANSFER_TEACHER_CAMPUS",
    entityType: "Teacher",
    entityId: id,
    beforeData,
    afterData: { campusId: targetCampusId },
    req,
  });

  return getTeacherById(id);
}

/** Resolves the calling user's own linked Teacher record — backs every
 * "My ..." self-service page a teacher-role user sees (dashboard, classes,
 * schedule, students). */
async function getMyTeacherRecord(userId) {
  const teacher = await prisma.teacher.findUnique({ where: { userId }, include: teacherInclude });
  if (!teacher) throw AppError.notFound("No teacher profile is linked to this account.");
  return serializeTeacher(teacher);
}

module.exports = {
  listTeachers,
  getTeacherById,
  createTeacher,
  updateTeacher,
  transferTeacherCampus,
  archiveTeacher,
  serializeTeacher,
  getMyTeacherRecord,
  // Exported so bulkImport.service.js can reuse the exact same
  // find-or-create-by-name logic for the Teachers sheet's Subjects column,
  // instead of duplicating it.
  findOrCreateSubjectsByName,
};
