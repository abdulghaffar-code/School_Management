const { prisma } = require("../config/prisma");
const { env } = require("../config/env");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { resolveCampusFilter, assertInCampusScope } = require("../utils/campusFilter");
const { generateStudentDisplayId } = require("./idGenerator.service");
const { hashPassword, generateTempPassword } = require("../utils/password");
const { writeAuditLog } = require("./audit.service");
const { logActivity } = require("./activity.service");
const mailerService = require("./mailer.service");
const authService = require("./auth.service");

const studentInclude = {
  classSection: { include: { grade: true } },
  guardian: true,
  customFeeHeads: { orderBy: { sortOrder: "asc" } },
};

function serializeStudent(student) {
  return {
    id: student.id,
    displayId: student.displayId,
    rollNo: student.rollNo,
    name: student.name,
    gender: student.gender,
    dob: student.dob,
    enrollmentDate: student.enrollmentDate,
    classSectionId: student.classSectionId,
    className: `${student.classSection.grade.name}, Section ${student.classSection.section}`,
    guardianName: student.guardian?.name,
    contact: student.guardian?.phone,
    email: student.guardian?.email,
    studentContact: student.studentContact,
    studentEmail: student.studentEmail,
    campusId: student.campusId,
    feeStatus: student.feeStatus,
    status: student.status,
    photoSeed: student.photoSeed,
    customFeeStructure: student.customFeeHeads?.map((h) => ({ id: h.id, label: h.label, amount: Number(h.amount) })) ?? [],
    userId: student.userId ?? null,
    guardianUserId: student.guardian?.userId ?? null,
  };
}

async function listStudents(query, campusScope) {
  const effectiveCampusId = resolveCampusFilter(campusScope, query.campusId);
  const where = {
    ...(effectiveCampusId ? { campusId: effectiveCampusId } : {}),
    ...(query.classSectionId ? { classSectionId: query.classSectionId } : {}),
    ...(query.feeStatus ? { feeStatus: query.feeStatus } : {}),
    // Defaults to ACTIVE-only — a graduated/transferred/archived student
    // shouldn't silently linger in an ordinary roster (class lists,
    // attendance, fee collection). Pass `status` explicitly (e.g. from the
    // Students Directory's Status filter) to see a specific lifecycle state.
    status: query.status ?? "ACTIVE",
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" } },
            { rollNo: { contains: query.search, mode: "insensitive" } },
            { displayId: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.student.findMany({
      where,
      include: studentInclude,
      orderBy: query.sortBy ? { [query.sortBy]: query.sortDir } : { createdAt: "desc" },
      ...toPrismaPage(query),
    }),
    prisma.student.count({ where }),
  ]);
  return { data: rows.map(serializeStudent), meta: buildMeta(query, total) };
}

async function getStudentById(id, campusScope) {
  const student = await prisma.student.findUnique({ where: { id }, include: studentInclude });
  if (!student) throw AppError.notFound("Student not found.");
  // A campus-scoped caller must never be able to pull another campus's
  // student by editing the URL id (every LIST endpoint is already scoped;
  // the by-id endpoints were not). 404, not 403 — don't confirm existence.
  assertInCampusScope(student, campusScope, "Student");
  return serializeStudent(student);
}

async function nextRollNo(tx, classSection) {
  const count = await tx.student.count({ where: { classSectionId: classSection.id } });
  return `${classSection.code}${classSection.section} ${String(count + 1).padStart(2, "0")}`;
}

/**
 * Creates the student record, generating a collision-free displayId
 * atomically, reusing or creating a Guardian, and — for whichever of
 * student/guardian an email was provided — a real linked onboarding User
 * account with a securely generated temp password, returned to the caller
 * exactly once.
 */
async function createStudent(input, actorUserId, req) {
  // Portal-account roles are NEVER taken from the client. The caller used
  // to be able to pass any roleId here — including the super-admin role's
  // id — and a new login was minted with exactly that role: full privilege
  // escalation from any students:create holder. The student's own portal
  // account is by definition a student; the guardian's is by definition a
  // parent. (input.roleId is still accepted by the validator but ignored,
  // so older clients keep working.)
  const [classSection, campus, studentRole, parentRole] = await Promise.all([
    prisma.classSection.findUnique({ where: { id: input.classSectionId }, include: { grade: true } }),
    prisma.campus.findUnique({ where: { id: input.campusId } }),
    prisma.role.findUnique({ where: { shortCode: "student" } }),
    prisma.role.findUnique({ where: { shortCode: "parent" } }),
  ]);
  if (!classSection) throw AppError.badRequest("Selected class does not exist.");
  if (!campus) throw AppError.badRequest("Selected campus does not exist.");
  // Campus and class are chosen independently in the enroll form, so a
  // mismatched pair would silently file the student under one campus
  // while their class section (and every campus-scoped query on them)
  // belongs to another. The Student row's campusId is always derived from
  // the class section's own campus — the request's campusId must agree.
  if (classSection.campusId !== campus.id) {
    throw AppError.badRequest("The selected class belongs to a different campus than the selected campus. Pick a class at the chosen campus.");
  }
  if (!studentRole) throw AppError.badRequest('No "student" role is configured in this system — cannot enroll.');

  for (const email of [input.studentEmail, input.guardianEmail].filter(Boolean)) {
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) throw AppError.conflict(`An account already exists for ${email}.`);
  }

  const generatedCredentials = [];

  const student = await prisma.$transaction(async (tx) => {
    const displayId = await generateStudentDisplayId(tx, {
      campusId: campus.id,
      campusSequenceNumber: campus.sequenceNumber,
      gender: input.gender,
      date: new Date(),
    });

    let studentUserId = null;
    if (input.studentEmail) {
      const tempPassword = generateTempPassword();
      const user = await tx.user.create({
        data: {
          email: input.studentEmail,
          phone: input.studentContact || null,
          passwordHash: await hashPassword(tempPassword),
          roleId: studentRole.id,
          campusId: campus.id,
          mustChangePassword: true,
        },
      });
      studentUserId = user.id;
      generatedCredentials.push({ userId: user.id, label: "Student Login", email: input.studentEmail, roleName: studentRole.name, password: tempPassword });
    }

    let guardianUserId = null;
    if (input.guardianEmail) {
      const tempPassword = generateTempPassword();
      const user = await tx.user.create({
        data: {
          email: input.guardianEmail,
          phone: input.guardianPhone || null,
          passwordHash: await hashPassword(tempPassword),
          roleId: parentRole ? parentRole.id : studentRole.id,
          campusId: campus.id,
          mustChangePassword: true,
        },
      });
      guardianUserId = user.id;
      generatedCredentials.push({
        userId: user.id,
        label: "Parent or Guardian Login",
        email: input.guardianEmail,
        roleName: parentRole ? parentRole.name : studentRole.name,
        password: tempPassword,
      });
    }

    const guardian = await tx.guardian.create({
      data: {
        name: input.guardianName || "Not provided",
        phone: input.guardianPhone || "Not provided",
        email: input.guardianEmail || null,
        userId: guardianUserId,
      },
    });

    const rollNo = input.rollNo?.trim() || (await nextRollNo(tx, classSection));

    const created = await tx.student.create({
      data: {
        displayId,
        rollNo,
        name: input.name,
        gender: input.gender,
        dob: input.dob ?? new Date("2010-01-01"),
        // The student's actual joining date (defaults to today when not
        // provided). Gates attendance-roster visibility — a student never
        // appears for a date before they joined.
        enrollmentDate: input.enrollmentDate ?? new Date(),
        classSectionId: classSection.id,
        guardianId: guardian.id,
        studentContact: input.studentContact || null,
        studentEmail: input.studentEmail || null,
        userId: studentUserId,
        campusId: campus.id,
        photoSeed: input.name,
      },
    });

    return tx.student.findUnique({ where: { id: created.id }, include: studentInclude });
  });

  await writeAuditLog({
    actorUserId,
    action: "CREATE_STUDENT",
    entityType: "Student",
    entityId: student.id,
    afterData: { ...input, studentEmail: input.studentEmail ? "[provided]" : null, guardianEmail: input.guardianEmail ? "[provided]" : null },
    req,
  });
  await logActivity({
    title: "New Student Enrolled",
    detail: `${student.name}, ${student.classSection.grade.name}, Section ${student.classSection.section}`,
    icon: "user-plus",
    actorUserId,
    campusId: student.campusId,
    relatedStudentId: student.id,
    relatedClassSectionId: student.classSectionId,
  });

  // After the transaction has committed, and deliberately NOT awaited — a
  // slow or unreachable SMTP server (common on free PaaS egress) must
  // never delay the API response the frontend is waiting on, on top of
  // never rolling back an already-successful account creation. Each
  // send is still wrapped so a rejected invite-token/email promise
  // doesn't surface as an unhandled rejection.
  for (const cred of generatedCredentials) {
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

  return { student: serializeStudent(student), credentials: generatedCredentials, emailAttempted: mailerService.isMailerConfigured() };
}

async function updateStudent(id, input, actorUserId, req, campusScope) {
  const existing = await prisma.student.findUnique({ where: { id }, include: { guardian: true } });
  if (!existing) throw AppError.notFound("Student not found.");
  assertInCampusScope(existing, campusScope, "Student");

  // Class (and with it campus) can be edited — but only as a matched pair:
  // a Student row's campusId is always derived from its class section's own
  // campus (same invariant createStudent enforces). A campus-only change
  // would silently desync the two, and a cross-campus class move is what
  // transferStudentCampus (with its cross-campus-role gate) exists for.
  if (input.campusId && input.campusId !== existing.campusId && !input.classSectionId) {
    throw AppError.badRequest("Moving a student to another campus requires choosing their new class too. Use Transfer Campus.");
  }

  let classSection = null;
  if (input.classSectionId && input.classSectionId !== existing.classSectionId) {
    classSection = await prisma.classSection.findUnique({ where: { id: input.classSectionId } });
    if (!classSection) throw AppError.badRequest("Selected class does not exist.");
    if (classSection.status !== "ACTIVE") throw AppError.badRequest("Selected class is archived — pick an active class.");
    const targetCampusId = input.campusId ?? existing.campusId;
    if (classSection.campusId !== targetCampusId) {
      throw AppError.badRequest("The selected class belongs to a different campus than the student. Pick a class at the student's campus, or use Transfer Campus for a cross-campus move.");
    }
    // Roll numbers are unique per class section — moving a student in with
    // their old roll no could collide with an existing one.
    if (input.rollNo?.trim()) {
      const rollClash = await prisma.student.findFirst({
        where: { classSectionId: classSection.id, rollNo: input.rollNo.trim(), id: { not: id } },
      });
      if (rollClash) throw AppError.conflict(`Roll number "${input.rollNo.trim()}" is already taken in that class.`);
    }
  }

  // A student email means a portal login — if it's being set for the first
  // time, mint the account right here (same flow createStudent uses),
  // otherwise an edited-but-never-created login would silently never exist.
  let createdStudentCredential = null;
  const email = input.studentEmail?.trim().toLowerCase();
  if (email && email !== (existing.studentEmail ?? "").toLowerCase() && !existing.userId) {
    const clash = await prisma.user.findUnique({ where: { email } });
    if (clash) throw AppError.conflict(`An account already exists for ${email}.`);
    const studentRole = await prisma.role.findUnique({ where: { shortCode: "student" } });
    if (!studentRole) throw AppError.badRequest('No "student" role is configured in this system — cannot create the student login.');
    const tempPassword = generateTempPassword();
    const user = await prisma.user.create({
      data: {
        email,
        phone: input.studentContact?.trim() || null,
        passwordHash: await hashPassword(tempPassword),
        roleId: studentRole.id,
        campusId: existing.campusId,
        mustChangePassword: true,
      },
    });
    createdStudentCredential = { email, password: tempPassword, roleName: studentRole.name };
    await prisma.student.update({ where: { id }, data: { userId: user.id } });
  }

  await prisma.$transaction(async (tx) => {
    await tx.student.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.dob !== undefined && { dob: input.dob }),
        ...(input.gender !== undefined && { gender: input.gender }),
        ...(input.enrollmentDate !== undefined && { enrollmentDate: input.enrollmentDate }),
        ...(input.studentContact !== undefined && { studentContact: input.studentContact.trim() || null }),
        ...(email !== undefined && { studentEmail: email || null }),
        ...(classSection && { classSectionId: classSection.id, campusId: classSection.campusId }),
        ...(input.rollNo !== undefined && input.rollNo.trim() !== "" && { rollNo: input.rollNo.trim() }),
      },
    });
    if (input.guardianName || input.guardianPhone || input.guardianEmail) {
      await tx.guardian.update({
        where: { id: existing.guardianId },
        data: { name: input.guardianName, phone: input.guardianPhone, email: input.guardianEmail || undefined },
      });
    }
  });

  await writeAuditLog({ actorUserId, action: "UPDATE_STUDENT", entityType: "Student", entityId: id, beforeData: existing, afterData: input, req });

  // Best-effort welcome email for a newly minted login — never blocks the
  // PATCH response, same convention as createStudent.
  if (createdStudentCredential) {
    const refreshed = await prisma.student.findUnique({ where: { id }, include: { user: true } });
    if (refreshed?.userId) {
      (async () => {
        try {
          const inviteToken = await authService.createLoginInviteToken(refreshed.userId);
          const loginUrl = `${env.FRONTEND_URL}/welcome?token=${inviteToken}`;
          await mailerService.sendWelcomeEmail({
            to: createdStudentCredential.email,
            name: "Student Login",
            roleName: createdStudentCredential.roleName,
            password: createdStudentCredential.password,
            loginUrl,
          });
        } catch (err) {
          console.warn(`[mailer] Welcome email flow failed for ${createdStudentCredential.email}:`, err.message);
        }
      })();
    }
  }

  return getStudentById(id, campusScope);
}

/**
 * Bulk-promotes a set of students into a different class section (e.g. the
 * annual "move everyone who passed into next grade" workflow). Unlike
 * updateStudent, this is intentionally its own endpoint: it's a distinct
 * academic-year operation, not a general profile edit, and every affected
 * student gets its own audit log row so a promotion batch is traceable
 * student-by-student later.
 */
async function migrateStudents(studentIds, targetClassSectionId, actorUserId, req, campusScope) {
  const targetSection = await prisma.classSection.findUnique({ where: { id: targetClassSectionId } });
  if (!targetSection) throw AppError.badRequest("Target class section does not exist.");

  const students = await prisma.student.findMany({ where: { id: { in: studentIds } } });
  // Whole-batch scope check: one out-of-campus id fails the whole request
  // (all-or-nothing transaction — see below), and a cross-campus caller
  // (campusScope null) passes freely. 404, not 403 — don't confirm which
  // ids exist on other campuses.
  if (campusScope && students.some((s) => s.campusId !== campusScope)) {
    throw AppError.notFound("Student not found.");
  }
  if (students.length !== studentIds.length) throw AppError.badRequest("One or more selected students could not be found.");
  const inactive = students.find((s) => s.status !== "ACTIVE");
  if (inactive) throw AppError.badRequest(`${inactive.name} is not an active student and cannot be migrated.`);
  // ClassSection is campus-scoped — this endpoint is for same-campus
  // grade/section promotion only. A cross-campus move must go through
  // transferStudentCampus, which also updates campusId itself; without this
  // guard a student's campusId and classSection.campusId could silently
  // desync.
  const crossCampus = students.find((s) => s.campusId !== targetSection.campusId);
  if (crossCampus) {
    throw AppError.badRequest(
      `${crossCampus.name} belongs to a different campus than the target class section. Use Transfer Campus to move a student between campuses.`,
    );
  }

  await prisma.$transaction(async (tx) => {
    for (const student of students) {
      await tx.student.update({ where: { id: student.id }, data: { classSectionId: targetClassSectionId } });
    }
  });

  // Audit logging happens after the transaction commits (matching the
  // convention elsewhere in this service layer, e.g. grade.service.js) so a
  // rolled-back migration never leaves behind audit rows for a change that
  // didn't actually happen.
  for (const student of students) {
    await writeAuditLog({
      actorUserId,
      action: "MIGRATE_STUDENT",
      entityType: "Student",
      entityId: student.id,
      beforeData: { classSectionId: student.classSectionId },
      afterData: { classSectionId: targetClassSectionId },
      req,
    });
  }

  const updated = await prisma.student.findMany({ where: { id: { in: studentIds } }, include: studentInclude });
  return updated.map(serializeStudent);
}

/**
 * Runs a whole school's annual promotion in one shot — some class sections
 * move up a grade (PROMOTE groups), some graduate out entirely (GRADUATE
 * groups) — all inside a single transaction, so the school is never left
 * half-promoted by a mid-run failure. Each student may appear in at most
 * one group; anyone not listed in any group simply isn't touched — that's
 * how "hold this student back in their current class" works, by leaving
 * them out of every group.
 */
async function migrateStudentsBatch(groups, actorUserId, req, campusScope) {
  const allStudentIds = groups.flatMap((g) => g.studentIds);
  const duplicateId = allStudentIds.find((id, index) => allStudentIds.indexOf(id) !== index);
  if (duplicateId) {
    throw AppError.badRequest("A student cannot appear in more than one promotion or graduation group.");
  }

  const students = await prisma.student.findMany({ where: { id: { in: allStudentIds } } });
  if (students.length !== allStudentIds.length) {
    throw AppError.badRequest("One or more selected students could not be found.");
  }
  // Scope: a campus-scoped caller can only promote/graduate their own
  // campus's students.
  if (campusScope && students.some((s) => s.campusId !== campusScope)) {
    throw AppError.notFound("Student not found.");
  }
  const studentsById = new Map(students.map((s) => [s.id, s]));
  const inactive = students.find((s) => s.status !== "ACTIVE");
  if (inactive) throw AppError.badRequest(`${inactive.name} is not an active student and cannot be included in this run.`);

  // Validate every PROMOTE group's target section up front — same
  // same-campus guard as migrateStudents, checked before touching the
  // database so a bad target in one group fails the whole run cleanly.
  const promoteGroups = groups.filter((g) => g.type === "PROMOTE");
  const targetSectionIds = [...new Set(promoteGroups.map((g) => g.targetClassSectionId))];
  const targetSections = await prisma.classSection.findMany({ where: { id: { in: targetSectionIds } } });
  const targetSectionsById = new Map(targetSections.map((s) => [s.id, s]));
  for (const group of promoteGroups) {
    const targetSection = targetSectionsById.get(group.targetClassSectionId);
    if (!targetSection) throw AppError.badRequest("One or more target class sections do not exist.");
    for (const studentId of group.studentIds) {
      const student = studentsById.get(studentId);
      if (student.campusId !== targetSection.campusId) {
        throw AppError.badRequest(
          `${student.name} belongs to a different campus than the target class section. Use Transfer Campus to move a student between campuses.`,
        );
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const group of groups) {
      if (group.type === "PROMOTE") {
        for (const studentId of group.studentIds) {
          await tx.student.update({ where: { id: studentId }, data: { classSectionId: group.targetClassSectionId } });
        }
      } else {
        for (const studentId of group.studentIds) {
          const student = studentsById.get(studentId);
          await tx.student.update({
            where: { id: studentId },
            data: { status: "GRADUATED", archivedAt: new Date(), archivedReason: "Annual promotion — graduated" },
          });
          if (student.userId) {
            await tx.user.update({ where: { id: student.userId }, data: { status: "SUSPENDED", tokenVersion: { increment: 1 } } });
          }
        }
      }
    }
  });

  // Audit logging happens after the transaction commits, same convention
  // as migrateStudents/archiveStudent — a rolled-back run never leaves
  // behind audit rows for a change that didn't actually happen.
  let promoted = 0;
  let graduated = 0;
  for (const group of groups) {
    for (const studentId of group.studentIds) {
      const student = studentsById.get(studentId);
      if (group.type === "PROMOTE") {
        promoted += 1;
        await writeAuditLog({
          actorUserId,
          action: "MIGRATE_STUDENT",
          entityType: "Student",
          entityId: studentId,
          beforeData: { classSectionId: student.classSectionId },
          afterData: { classSectionId: group.targetClassSectionId },
          req,
        });
      } else {
        graduated += 1;
        await writeAuditLog({
          actorUserId,
          action: "GRADUATE_STUDENT",
          entityType: "Student",
          entityId: studentId,
          beforeData: { status: student.status },
          afterData: { status: "GRADUATED" },
          req,
        });
      }
    }
  }

  return { promoted, graduated };
}

/**
 * Moves a student to a different campus, into a class section that actually
 * belongs to that campus (ClassSection is campus-scoped, so the old
 * classSectionId is meaningless in the new campus). Deliberately leaves
 * displayId, rollNo, and status untouched: displayId is never used as a
 * foreign key anywhere in this schema, so keeping it stable is safe and
 * avoids making prior receipts/records look mismatched; status stays
 * "ACTIVE" since StudentStatus.TRANSFERRED means "left the school entirely"
 * (set by archiveStudent), a different concept from an internal campus
 * move. Restricted to cross-campus roles — checked explicitly here since
 * requirePermission has no notion of campus boundaries.
 */
async function transferStudentCampus(id, { targetCampusId, targetClassSectionId }, actorUser, req) {
  if (!actorUser.role.isCrossCampus) {
    throw AppError.forbidden("Only cross-campus roles can transfer a student to a different campus.");
  }

  const student = await prisma.student.findUnique({ where: { id } });
  if (!student) throw AppError.notFound("Student not found.");
  if (student.status !== "ACTIVE") throw AppError.badRequest("Only an active student can be transferred.");
  if (student.campusId === targetCampusId) throw AppError.badRequest("This student is already at that campus.");

  const [targetCampus, targetSection] = await Promise.all([
    prisma.campus.findUnique({ where: { id: targetCampusId } }),
    prisma.classSection.findUnique({ where: { id: targetClassSectionId } }),
  ]);
  if (!targetCampus || targetCampus.status !== "ACTIVE") {
    throw AppError.badRequest("Selected campus does not exist or is not active.");
  }
  if (!targetSection || targetSection.campusId !== targetCampusId) {
    throw AppError.badRequest("Selected class section does not belong to the target campus.");
  }

  const beforeData = { campusId: student.campusId, classSectionId: student.classSectionId };
  await prisma.student.update({ where: { id }, data: { campusId: targetCampusId, classSectionId: targetClassSectionId } });

  await writeAuditLog({
    actorUserId: actorUser.id,
    action: "TRANSFER_STUDENT_CAMPUS",
    entityType: "Student",
    entityId: id,
    beforeData,
    afterData: { campusId: targetCampusId, classSectionId: targetClassSectionId },
    req,
  });

  return getStudentById(id);
}

async function archiveStudent(id, { status, reason }, actorUserId, req, campusScope) {
  const existing = await prisma.student.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Student not found.");
  assertInCampusScope(existing, campusScope, "Student");

  const student = await prisma.student.update({
    where: { id },
    data: { status, archivedAt: new Date(), archivedReason: reason ?? null },
    include: studentInclude,
  });

  if (existing.userId) {
    await prisma.user.update({ where: { id: existing.userId }, data: { status: "SUSPENDED", tokenVersion: { increment: 1 } } });
  }

  await writeAuditLog({ actorUserId, action: "ARCHIVE_STUDENT", entityType: "Student", entityId: id, afterData: { status, reason }, req });
  return serializeStudent(student);
}

/** Reverse of archiveStudent — reactivates a graduated/transferred/
 * archived student: status back to ACTIVE, archivedAt/Reason cleared, and
 * their suspended portal login reinstated with a token bump so any
 * suspended session dies. The permanent-delete path stays the one and only
 * way to erase a left student; this just undoes an archive. */
async function unarchiveStudent(id, actorUserId, req, campusScope) {
  const existing = await prisma.student.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Student not found.");
  assertInCampusScope(existing, campusScope, "Student");
  if (existing.status === "ACTIVE") throw AppError.badRequest("This student is already active.");

  // Their class section may have been deleted or archived while they were
  // away — reactivation would otherwise strand them on a dead class.
  const classSection = await prisma.classSection.findUnique({ where: { id: existing.classSectionId } });
  if (!classSection || classSection.status !== "ACTIVE") {
    throw AppError.conflict("This student's old class no longer exists or is archived. Move them to a class first via Class Migration.");
  }

  const student = await prisma.student.update({
    where: { id },
    data: { status: "ACTIVE", archivedAt: null, archivedReason: null },
    include: studentInclude,
  });

  if (existing.userId) {
    await prisma.user.update({ where: { id: existing.userId }, data: { status: "ACTIVE", tokenVersion: { increment: 1 } } });
  }

  await writeAuditLog({ actorUserId, action: "UNARCHIVE_STUDENT", entityType: "Student", entityId: id, beforeData: { status: existing.status }, req });
  return serializeStudent(student);
}

/** Both getDeletionSummary and permanentlyDeleteStudent are restricted to
 * the literal Super Admin role — not just any role a "students:delete"
 * permission happens to be granted to, and not isCrossCampus in general
 * (a future cross-campus role shouldn't automatically inherit this). Also
 * only ever allowed on a student who has already left active enrollment —
 * this is cleanup for old records, never a shortcut around archival. */
function assertCanPermanentlyDeleteStudent(actorUser, student) {
  if (actorUser.role.shortCode !== "super_admin") {
    throw AppError.forbidden("Only a Super Admin can permanently delete a student's records.");
  }
  if (student.status === "ACTIVE") {
    throw AppError.badRequest("Only a graduated, transferred, or archived student can be permanently deleted.");
  }
}

/** Preview shown before permanentlyDeleteStudent — lets the admin see
 * exactly what's about to be erased (and confirm it's really the record
 * they mean) before committing to an irreversible action. */
async function getDeletionSummary(id, actorUser, campusScope) {
  const student = await prisma.student.findUnique({ where: { id } });
  if (!student) throw AppError.notFound("Student not found.");
  assertInCampusScope(student, campusScope, "Student");
  assertCanPermanentlyDeleteStudent(actorUser, student);

  const [feeTransactionAgg, attendanceRecordCount, fileCount] = await Promise.all([
    prisma.feeTransaction.aggregate({ where: { studentId: id }, _count: true, _sum: { amount: true } }),
    prisma.studentAttendance.count({ where: { studentId: id } }),
    prisma.file.count({ where: { relatedStudentId: id } }),
  ]);

  return {
    name: student.name,
    displayId: student.displayId,
    status: student.status,
    feeTransactionCount: feeTransactionAgg._count,
    feeTransactionTotal: Number(feeTransactionAgg._sum.amount ?? 0),
    attendanceRecordCount,
    fileCount,
    hasLoginAccount: !!student.userId,
  };
}

/**
 * Genuinely, irreversibly deletes a student's record and every academic/
 * financial row tied to it — the escape hatch PROJECT_RULES.md's "prefer
 * archival" guidance still leaves room for, deliberately narrow (Super
 * Admin only, already-archived students only). Unlike every other mutation
 * in this file, there is no soft-delete fallback here: rows are gone. The
 * one durable trace is the AuditLog entry written after commit — its
 * entityId is a plain string (see schema.prisma), so it survives the
 * student it points to no longer existing.
 *
 * Deliberately does NOT delete the student's linked User account (if any)
 * — it's already SUSPENDED from graduation/archival, and several tables
 * (e.g. File.uploadedByUserId) hold required, non-nullable FKs to User, so
 * safely unwinding those is a separate concern. The orphaned suspended
 * login is a negligible leftover, not the data this operation exists to
 * reclaim.
 */
async function permanentlyDeleteStudent(id, actorUser, req, campusScope) {
  const student = await prisma.student.findUnique({ where: { id }, include: { classSection: { include: { grade: true } } } });
  if (!student) throw AppError.notFound("Student not found.");
  assertInCampusScope(student, campusScope, "Student");
  assertCanPermanentlyDeleteStudent(actorUser, student);

  const summary = await getDeletionSummary(id, actorUser, campusScope);

  await prisma.$transaction(async (tx) => {
    const [transactions, invoices] = await Promise.all([
      tx.feeTransaction.findMany({ where: { studentId: id }, select: { id: true } }),
      tx.feeInvoice.findMany({ where: { studentId: id }, select: { id: true } }),
    ]);
    const transactionIds = transactions.map((t) => t.id);
    const invoiceIds = invoices.map((i) => i.id);

    // Detach (never delete) rows that reference this student only in
    // passing — they stay meaningful on their own once the pointer is gone.
    await tx.activityLogEntry.updateMany({ where: { relatedStudentId: id }, data: { relatedStudentId: null } });
    if (transactionIds.length > 0) {
      await tx.activityLogEntry.updateMany({ where: { relatedTransactionId: { in: transactionIds } }, data: { relatedTransactionId: null } });
    }
    await tx.file.updateMany({ where: { relatedStudentId: id }, data: { relatedStudentId: null } });
    await tx.contactMessage.updateMany({ where: { aboutStudentId: id }, data: { aboutStudentId: null } });

    // FeeInvoicePayment is the one join table with no cascade defined on
    // either side — must be cleared explicitly before its parents go.
    if (transactionIds.length > 0 || invoiceIds.length > 0) {
      await tx.feeInvoicePayment.deleteMany({
        where: { OR: [{ transactionId: { in: transactionIds } }, { invoiceId: { in: invoiceIds } }] },
      });
    }

    await tx.feeTransaction.deleteMany({ where: { studentId: id } }); // FeeTransactionItem cascades
    await tx.feeInvoice.deleteMany({ where: { studentId: id } }); // FeeInvoiceItem cascades
    await tx.studentAttendance.deleteMany({ where: { studentId: id } });
    await tx.student.delete({ where: { id } }); // StudentFeeOverrideHead cascades
  });

  await writeAuditLog({
    actorUserId: actorUser.id,
    action: "PERMANENTLY_DELETE_STUDENT",
    entityType: "Student",
    entityId: id,
    beforeData: {
      ...summary,
      className: student.classSection ? `${student.classSection.grade.name}, Section ${student.classSection.section}` : null,
      campusId: student.campusId,
    },
    req,
  });
}

/**
 * Effective fee precedence: a per-student override (if set and non-empty)
 * takes priority over the student's grade's default fee structure. Never
 * trust a client-supplied amount for anything derived from this.
 */
async function getEffectiveFee(id, campusScope) {
  const student = await prisma.student.findUnique({
    where: { id },
    include: { customFeeHeads: true, classSection: { include: { grade: { include: { feeHeads: true } } } } },
  });
  if (!student) throw AppError.notFound("Student not found.");
  assertInCampusScope(student, campusScope, "Student");

  const source = student.customFeeHeads.length > 0 ? student.customFeeHeads : student.classSection.grade.feeHeads;
  const feeStructure = source.map((h) => ({ id: h.id, label: h.label, amount: Number(h.amount) }));
  const total = feeStructure.reduce((sum, h) => sum + h.amount, 0);

  return { feeStructure, total, isCustom: student.customFeeHeads.length > 0 };
}

async function setFeeOverride(id, { feeHeads }, actorUserId, req, campusScope) {
  const existing = await prisma.student.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Student not found.");
  assertInCampusScope(existing, campusScope, "Student");

  const total = feeHeads.reduce((sum, h) => sum + h.amount, 0);

  await prisma.$transaction(async (tx) => {
    await tx.studentFeeOverrideHead.deleteMany({ where: { studentId: id } });
    for (const [index, head] of feeHeads.entries()) {
      await tx.studentFeeOverrideHead.create({ data: { studentId: id, label: head.label, amount: head.amount, sortOrder: index } });
    }
  });

  await writeAuditLog({ actorUserId, action: "SET_STUDENT_FEE_OVERRIDE", entityType: "Student", entityId: id, afterData: { feeHeads, total }, req });
  return getEffectiveFee(id);
}

/** Resolves the calling user's own linked Student record — backs every
 * "My ..." self-service page a student-role user sees (dashboard,
 * attendance, fees, schedule). */
async function getMyStudentRecord(userId) {
  const student = await prisma.student.findUnique({ where: { userId }, include: studentInclude });
  if (!student) throw AppError.notFound("No student profile is linked to this account.");
  return serializeStudent(student);
}

/** Resolves the calling user's linked Guardian record and returns every
 * student under it — backs a parent-role user's "My Children" self-service
 * pages. A guardian with no linked students yet gets an empty list, not an
 * error (unlike getMyStudentRecord, this isn't itself proof of misconfiguration). */
async function getMyChildren(userId) {
  const guardian = await prisma.guardian.findUnique({ where: { userId } });
  if (!guardian) throw AppError.notFound("No guardian profile is linked to this account.");
  const students = await prisma.student.findMany({ where: { guardianId: guardian.id }, include: studentInclude });
  return students.map(serializeStudent);
}

/** Every student id the caller is allowed to see personal records (fee
 * receipts, etc.) for: their own single id if they're a student, or every
 * child's id if they're a guardian. Returns [] rather than throwing for a
 * caller with neither profile linked — unlike getMyStudentRecord/
 * getMyChildren, callers of this helper (self-service receipt endpoints)
 * treat "nothing visible" as a normal, empty result, not a config error. */
async function getMyOrChildStudentIds(userId) {
  const ownStudent = await prisma.student.findUnique({ where: { userId }, select: { id: true } });
  if (ownStudent) return [ownStudent.id];

  const guardian = await prisma.guardian.findUnique({ where: { userId } });
  if (!guardian) return [];
  const children = await prisma.student.findMany({ where: { guardianId: guardian.id }, select: { id: true } });
  return children.map((c) => c.id);
}

module.exports = {
  listStudents,
  getStudentById,
  createStudent,
  updateStudent,
  migrateStudents,
  migrateStudentsBatch,
  transferStudentCampus,
  archiveStudent,
  unarchiveStudent,
  getDeletionSummary,
  permanentlyDeleteStudent,
  getEffectiveFee,
  setFeeOverride,
  serializeStudent,
  getMyStudentRecord,
  getMyChildren,
  getMyOrChildStudentIds,
};
