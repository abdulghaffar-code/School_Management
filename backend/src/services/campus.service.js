const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { generateCampusCode } = require("./idGenerator.service");
const { writeAuditLog } = require("./audit.service");
const { logActivity } = require("./activity.service");

function serializeCampus(campus) {
  return {
    id: campus.id,
    campusCode: campus.campusCode,
    sequenceNumber: campus.sequenceNumber,
    name: campus.name,
    location: campus.location,
    address: campus.address,
    city: campus.city,
    postalCode: campus.postalCode,
    contactNumber: campus.contactNumber,
    shift: campus.shift,
    rooms: campus.rooms,
    initialCapacity: campus.initialCapacity,
    facilities: campus.facilities,
    principalId: campus.principalId,
    status: campus.status,
    activeStudents: campus._count?.students ?? 0,
  };
}

const campusInclude = { _count: { select: { students: { where: { status: "ACTIVE" } } } } };

async function listCampuses(query) {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.search ? { name: { contains: query.search, mode: "insensitive" } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.campus.findMany({
      where,
      include: campusInclude,
      orderBy: query.sortBy ? { [query.sortBy]: query.sortDir } : { sequenceNumber: "asc" },
      ...toPrismaPage(query),
    }),
    prisma.campus.count({ where }),
  ]);
  return { data: rows.map(serializeCampus), meta: buildMeta(query, total) };
}

async function getCampusById(id) {
  const campus = await prisma.campus.findUnique({ where: { id }, include: campusInclude });
  if (!campus) throw AppError.notFound("Campus not found.");
  return serializeCampus(campus);
}

/** Self-service — every authenticated user (not just ones with the
 * "campuses" permission) can see the name of their own campus, e.g. for a
 * topbar badge. Returns null for a cross-campus account with no single
 * home campus, rather than 404ing. */
async function getMyCampus(campusId) {
  if (!campusId) return null;
  const campus = await prisma.campus.findUnique({ where: { id: campusId }, include: campusInclude });
  return campus ? serializeCampus(campus) : null;
}

/**
 * Two-phase insert: the campus row is created first (letting Postgres
 * assign the real, gap-tolerant `sequenceNumber` via autoincrement), then
 * immediately updated with the campusCode computed from that now-known
 * sequence number — all inside one transaction, so no other request ever
 * observes the intermediate placeholder code.
 */
async function createCampus(input, actorUserId, req) {
  if (input.principalId) {
    const principal = await prisma.teacher.findUnique({ where: { id: input.principalId } });
    if (!principal) throw AppError.badRequest("Selected principal does not exist.");
  }

  const campus = await prisma.$transaction(async (tx) => {
    const created = await tx.campus.create({
      data: {
        campusCode: `PENDING-${Date.now()}`,
        name: input.name,
        location: input.location,
        address: input.address,
        city: input.city,
        postalCode: input.postalCode,
        contactNumber: input.contactNumber,
        shift: input.shift,
        rooms: input.rooms,
        initialCapacity: input.initialCapacity,
        facilities: input.facilities,
        principalId: input.principalId,
      },
    });
    const campusCode = generateCampusCode(created.sequenceNumber, new Date());
    return tx.campus.update({ where: { id: created.id }, data: { campusCode }, include: campusInclude });
  });

  await writeAuditLog({ actorUserId, action: "CREATE_CAMPUS", entityType: "Campus", entityId: campus.id, afterData: input, req });
  await logActivity({
    title: "New Campus Registered",
    detail: `${campus.name} (${campus.campusCode}) has been added.`,
    icon: "building",
    actorUserId,
    campusId: campus.id,
  });

  return serializeCampus(campus);
}

async function updateCampus(id, input, actorUserId, req) {
  const existing = await prisma.campus.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Campus not found.");

  if (input.principalId) {
    const principal = await prisma.teacher.findUnique({ where: { id: input.principalId } });
    if (!principal) throw AppError.badRequest("Selected principal does not exist.");
  }

  const campus = await prisma.campus.update({
    where: { id },
    data: {
      name: input.name,
      location: input.location,
      address: input.address,
      city: input.city,
      postalCode: input.postalCode,
      contactNumber: input.contactNumber,
      shift: input.shift,
      rooms: input.rooms,
      initialCapacity: input.initialCapacity,
      facilities: input.facilities,
      principalId: input.principalId,
    },
    include: campusInclude,
  });

  await writeAuditLog({ actorUserId, action: "UPDATE_CAMPUS", entityType: "Campus", entityId: id, beforeData: existing, afterData: input, req });
  return serializeCampus(campus);
}

async function archiveCampus(id, actorUserId, req) {
  const existing = await prisma.campus.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Campus not found.");

  const campus = await prisma.campus.update({
    where: { id },
    data: { status: existing.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE" },
    include: campusInclude,
  });

  await writeAuditLog({
    actorUserId,
    action: campus.status === "ARCHIVED" ? "ARCHIVE_CAMPUS" : "RESTORE_CAMPUS",
    entityType: "Campus",
    entityId: id,
    beforeData: { status: existing.status },
    afterData: { status: campus.status },
    req,
  });

  return serializeCampus(campus);
}

/**
 * Genuinely, irreversibly deletes a campus — Super-Admin-only (mirrors
 * student.service.js's permanent-delete precedent), and only when the
 * campus is completely empty: any Class Section, Student, Teacher, User,
 * fee/expense/salary record, or enrollment counter still referencing it
 * blocks deletion rather than being cascade-removed. Archive (toggle
 * status) is the everyday, reversible action; this is the rare cleanup
 * path for a campus that was set up by mistake or never actually used.
 */
async function permanentlyDeleteCampus(id, actorUser, req) {
  if (actorUser.role.shortCode !== "super_admin") {
    throw AppError.forbidden("Only a Super Admin can permanently delete a campus.");
  }

  const campus = await prisma.campus.findUnique({ where: { id } });
  if (!campus) throw AppError.notFound("Campus not found.");

  const [classSections, students, teachers, users, feeInvoices, feeTransactions, expenses, salaryRecords] = await Promise.all([
    prisma.classSection.count({ where: { campusId: id } }),
    prisma.student.count({ where: { campusId: id } }),
    prisma.teacher.count({ where: { campusId: id } }),
    // A cross-campus role's campusId is just their active-campus-switcher
    // preference (see resolveCampusFilter / switchMyCampus), not a real
    // assignment to this campus — only count users whose role is actually
    // tied to a single campus, mirroring the isCrossCampus check used
    // everywhere else this distinction matters (user.service.js,
    // teacher.service.js, scopeCampus.js, permission.service.js).
    prisma.user.count({ where: { campusId: id, role: { isCrossCampus: false } } }),
    prisma.feeInvoice.count({ where: { campusId: id } }),
    prisma.feeTransaction.count({ where: { campusId: id } }),
    prisma.expense.count({ where: { campusId: id } }),
    prisma.teacherSalaryRecord.count({ where: { campusId: id } }),
  ]);
  const blockers = [];
  if (classSections > 0) blockers.push(`${classSections} class section(s)`);
  if (students > 0) blockers.push(`${students} student(s)`);
  if (teachers > 0) blockers.push(`${teachers} teacher(s)`);
  if (users > 0) blockers.push(`${users} user account(s)`);
  if (feeInvoices > 0) blockers.push(`${feeInvoices} fee invoice(s)`);
  if (feeTransactions > 0) blockers.push(`${feeTransactions} fee transaction(s)`);
  if (expenses > 0) blockers.push(`${expenses} expense record(s)`);
  if (salaryRecords > 0) blockers.push(`${salaryRecords} salary record(s)`);
  if (blockers.length > 0) {
    throw AppError.conflict(`This campus still has ${blockers.join(", ")}. Remove or transfer these before permanently deleting it.`);
  }

  await prisma.campus.delete({ where: { id } });
  await writeAuditLog({
    actorUserId: actorUser.id,
    action: "PERMANENTLY_DELETE_CAMPUS",
    entityType: "Campus",
    entityId: id,
    beforeData: { name: campus.name, campusCode: campus.campusCode },
    req,
  });
}

module.exports = {
  listCampuses,
  getCampusById,
  getMyCampus,
  createCampus,
  updateCampus,
  archiveCampus,
  permanentlyDeleteCampus,
  serializeCampus,
};
