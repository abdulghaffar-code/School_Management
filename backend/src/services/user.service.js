const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { verifyPassword } = require("../utils/password");
const { writeAuditLog } = require("./audit.service");
const authService = require("./auth.service");
const { toSessionUser } = authService;

function serializeUser(user) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    role: user.role.shortCode,
    roleName: user.role.name,
    campusId: user.campusId,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

async function listUsers(query, campusScope) {
  const where = {
    ...(campusScope ? { campusId: campusScope } : {}),
    ...(query.campusId ? { campusId: query.campusId } : {}),
    ...(query.roleId ? { roleId: query.roleId } : {}),
    ...(query.search ? { email: { contains: query.search, mode: "insensitive" } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      include: { role: true },
      orderBy: query.sortBy ? { [query.sortBy]: query.sortDir } : { createdAt: "desc" },
      ...toPrismaPage(query),
    }),
    prisma.user.count({ where }),
  ]);

  return { data: rows.map(serializeUser), meta: buildMeta(query, total) };
}

async function updateUserStatus(id, status, actorUserId, req) {
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("User not found.");

  const user = await prisma.user.update({
    where: { id },
    data: {
      status,
      // Suspending an account should also kill any live sessions immediately.
      ...(status === "SUSPENDED" ? { tokenVersion: { increment: 1 } } : {}),
    },
    include: { role: true },
  });

  if (status === "SUSPENDED") {
    await prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  await writeAuditLog({
    actorUserId,
    action: "UPDATE_USER_STATUS",
    entityType: "User",
    entityId: id,
    beforeData: { status: existing.status },
    afterData: { status },
    req,
  });

  return serializeUser(user);
}

/**
 * Self-service: lets a cross-campus user (super-admin) switch which campus
 * they're currently "working in" — updates their own User.campusId, which
 * is what the Topbar's campus badge (GET /campuses/me) reads. Restricted to
 * isCrossCampus roles: a non-cross-campus role's campusId is load-bearing
 * for their real data access via scopeCampus, so changing it is a genuine
 * access change that must go through an admin-driven transfer (see
 * transferTeacherCampus), never a casual self-service toggle. For a
 * cross-campus actor this changes nothing about what they can see — they
 * already have global access — it's purely a working-context default.
 */
async function switchMyCampus(actorUser, campusId, req) {
  if (!actorUser.role.isCrossCampus) {
    throw AppError.forbidden("Only cross-campus roles can switch their active campus.");
  }

  // campusId === null means "All Campuses" — clearing the selection, not
  // targeting a specific one, so there's no campus to validate.
  if (campusId !== null) {
    const campus = await prisma.campus.findUnique({ where: { id: campusId } });
    if (!campus || campus.status !== "ACTIVE") {
      throw AppError.badRequest("Selected campus does not exist or is not active.");
    }
  }

  const updated = await prisma.user.update({
    where: { id: actorUser.id },
    data: { campusId },
    include: { role: true, studentProfile: { select: { name: true } }, teacherProfile: { select: { name: true } } },
  });

  await writeAuditLog({
    actorUserId: actorUser.id,
    action: "SWITCH_ACTIVE_CAMPUS",
    entityType: "User",
    entityId: actorUser.id,
    beforeData: { campusId: actorUser.campusId },
    afterData: { campusId },
    req,
  });

  return toSessionUser(updated);
}

/**
 * Self-service profile update (Settings > Profile) — phone changes freely,
 * but email or a new password are security-sensitive: both REQUIRE the
 * caller's current password to confirm it's really them (protects against
 * someone with a few seconds of access to an already-unlocked, logged-in
 * session silently taking over the account). `actorUser` is `authenticate`
 * middleware's full load, which already carries `passwordHash` — no extra
 * fetch needed to verify it.
 *
 * A password change reuses auth.service.js#changePassword verbatim (bumps
 * tokenVersion, revokes every OTHER outstanding session, and re-issues a
 * fresh token pair for THIS one) rather than duplicating that logic here.
 */
async function updateMyProfile(actorUser, input, req) {
  const changingEmail = input.email !== undefined && input.email !== actorUser.email;
  const changingPassword = !!input.newPassword;

  if (changingEmail || changingPassword) {
    if (!input.currentPassword) {
      throw AppError.badRequest("Enter your current password to confirm this change.");
    }
    const currentPasswordOk = await verifyPassword(input.currentPassword, actorUser.passwordHash);
    if (!currentPasswordOk) {
      throw AppError.unauthorized("Current password is incorrect.");
    }
  }

  const data = {};
  if (input.phone !== undefined) data.phone = input.phone || null;
  if (changingEmail) {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) throw AppError.conflict(`An account already exists for ${input.email}.`);
    data.email = input.email;
  }

  if (Object.keys(data).length > 0) {
    await prisma.user.update({ where: { id: actorUser.id }, data });
    await writeAuditLog({
      actorUserId: actorUser.id,
      action: "UPDATE_MY_PROFILE",
      entityType: "User",
      entityId: actorUser.id,
      afterData: { emailChanged: changingEmail, phoneChanged: input.phone !== undefined },
      req,
    });
  }

  let tokens = null;
  if (changingPassword) {
    const result = await authService.changePassword(actorUser.id, input.newPassword, req);
    tokens = { accessToken: result.accessToken, refreshToken: result.refreshToken };
  }

  const fresh = await prisma.user.findUnique({
    where: { id: actorUser.id },
    include: { role: true, studentProfile: { select: { name: true } }, teacherProfile: { select: { name: true } } },
  });
  return { user: toSessionUser(fresh), tokens };
}

module.exports = { listUsers, updateUserStatus, switchMyCampus, updateMyProfile, serializeUser };
