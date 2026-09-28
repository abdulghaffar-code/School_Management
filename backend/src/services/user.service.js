const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { resolveCampusFilter } = require("../utils/campusFilter");
const { hashPassword, generateTempPassword, verifyPassword } = require("../utils/password");
const { writeAuditLog } = require("./audit.service");
const authService = require("./auth.service");
const { toSessionUser } = authService;
const { assertCanAssignRole } = require("./roleAssignment.service");
const mailerService = require("./mailer.service");
const { env } = require("../config/env");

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
  // `campusScope` is authoritative and never overridable by the client: it
  // used to be spread FIRST and then silently overridden by a query-string
  // `campusId`, letting any settings.userAccounts:view holder enumerate
  // every user account on every other campus just by editing ?campusId=.
  // resolveCampusFilter encodes exactly that precedence (own scope wins;
  // the query filter applies only for cross-campus roles). It also keeps a
  // campus-scoped caller's query.campusId from quietly WIDENING the result
  // (spreading both produced `campusId: <scope>` AND `campusId: <query>`
  // — last-spread wins in Prisma too, so the leak was real).
  const effectiveCampusId = resolveCampusFilter(campusScope, query.campusId);
  const where = {
    ...(effectiveCampusId ? { campusId: effectiveCampusId } : {}),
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

/**
 * Creates a standalone portal login — email + assigned role, with no
 * student/teacher/guardian profile attached. This is how a SECOND (third,
 * ...) Super Admin account comes to exist: the seed script only ever
 * bootstraps one, and every other account-creation path in the system
 * (createTeacher, createStudent) is a side effect of enrolling a person.
 *
 * Authorization is deliberately NOT a simple permission bit:
 *   - `assertCanAssignRole` is the exact guard role assignment already
 *     uses everywhere else: only a cross-campus (Super Admin) actor may
 *     assign the Super Admin role, and no one may assign a role carrying
 *     permissions beyond their own. A campus-scoped admin with
 *     settings.userAccounts:edit can therefore create accounts for their
 *     own campus, but can never mint an admin above themselves.
 *   - The route additionally requires settings + settings.userAccounts
 *     edit (see users.routes.js).
 *   - scopeCampus already rejected any body campusId other than the
 *     caller's own scope for a campus-scoped actor.
 *
 * A cross-campus target role (Super Admin) ignores campusId entirely —
 * those accounts are "All Campuses" by definition (User.campusId null is
 * the documented cross-campus default; see session.tsx / scopeCampus).
 * A campus-scoped target role must land on a real campus, or the account
 * would be unable to make a single request (scopeCampus rejects
 * campus-less non-cross-campus users), so it defaults to the caller's
 * own scope.
 *
 * Returns the generated temporary password exactly once (same contract as
 * createTeacher), and fires the welcome email off the request path for
 * the same reason: SMTP must never delay or roll back account creation.
 */
async function createUserAccount(input, actorUser, req, campusScope) {
  await assertCanAssignRole(actorUser, input.roleId);

  const role = await prisma.role.findUnique({ where: { id: input.roleId } });
  if (!role) throw AppError.badRequest("Selected role does not exist.");

  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw AppError.conflict(`An account already exists for ${input.email}.`);

  const campusId = role.isCrossCampus ? null : input.campusId ?? campusScope ?? null;
  if (!role.isCrossCampus && !campusId) {
    throw AppError.badRequest("Select a campus for this account.");
  }
  if (campusId) {
    const campus = await prisma.campus.findUnique({ where: { id: campusId } });
    if (!campus) throw AppError.badRequest("Selected campus does not exist.");
  }

  const tempPassword = generateTempPassword();
  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash: await hashPassword(tempPassword),
      roleId: role.id,
      campusId,
      mustChangePassword: true,
    },
    include: { role: true },
  });

  await writeAuditLog({
    actorUserId: actorUser.id,
    action: "CREATE_USER_ACCOUNT",
    entityType: "User",
    entityId: user.id,
    afterData: { email: user.email, roleId: role.id, roleName: role.name, campusId },
    req,
  });

  const credentials = [{ userId: user.id, label: `${role.name} Login`, email: user.email, roleName: role.name, password: tempPassword }];

  // Fire-and-forget, deliberately not awaited — identical to
  // teacher.service.js#createTeacher: a slow/unreachable SMTP must never
  // delay the API response or roll back an already-created account. Each
  // send is individually wrapped so a rejected promise can't surface as
  // an unhandled rejection.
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

  return { user: serializeUser(user), credentials, emailAttempted: mailerService.isMailerConfigured() };
}

async function updateUserStatus(id, status, actorUser, req) {
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("User not found.");

  // Campus-scoped admins can only ever manage accounts on their own
  // campus — the route's permission gate has no notion of campus, and
  // scopeCampus only checks the request BODY for a campusId, never the
  // target user's record. Without this, a campus admin could suspend (or
  // re-activate) any account anywhere in the system, including a super
  // admin's, by id alone. 404 rather than 403 so out-of-scope ids can't
  // even be confirmed to exist. (campusScope comes from
  // middleware/scopeCampus.js on the request, null for cross-campus roles.)
  if (req.campusScope && existing.campusId !== req.campusScope) {
    throw AppError.notFound("User not found.");
  }
  // No account may lock a super admin out of the system — not even
  // another super admin. Locking the last (or any) super-admin login is
  // the one irreversible administrative lockout: there is no one left
  // with standing to undo it.
  if (existing.role.shortCode === "super_admin" && status === "SUSPENDED") {
    throw AppError.forbidden("Super admin accounts cannot be suspended.");
  }
  // A user can never flip their own account's status — an admin suspending
  // themselves mid-session leaves the campus with no active admin and no
  // one with permission to undo it.
  if (existing.id === actorUser.id) {
    throw AppError.forbidden("You cannot change the status of your own account.");
  }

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
    actorUserId: actorUser.id,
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
    // currentPassword is passed through so changePassword's own guard
    // re-verifies it (this path already checked it above; the service
    // would otherwise reject the call as session-cookie-only).
    const result = await authService.changePassword(actorUser.id, input.newPassword, req, { currentPassword: input.currentPassword });
    tokens = { accessToken: result.accessToken, refreshToken: result.refreshToken };
  }

  const fresh = await prisma.user.findUnique({
    where: { id: actorUser.id },
    include: { role: true, studentProfile: { select: { name: true } }, teacherProfile: { select: { name: true } } },
  });
  return { user: toSessionUser(fresh), tokens };
}

module.exports = { listUsers, createUserAccount, updateUserStatus, switchMyCampus, updateMyProfile, serializeUser };
