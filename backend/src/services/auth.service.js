const { prisma } = require("../config/prisma");
const { env } = require("../config/env");
const { AppError } = require("../utils/appError");
const {
  hashPassword,
  verifyPassword,
  generateOtp,
} = require("../utils/password");
const {
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  hashToken,
  refreshExpiryDate,
  signResetToken,
  verifyResetToken,
  parseDurationToMs,
} = require("../utils/tokens");
const { writeAuditLog } = require("./audit.service");

const userWithRole = {
  include: {
    role: true,
    studentProfile: { select: { name: true } },
    teacherProfile: { select: { name: true } },
  },
};

function toSessionUser(user) {
  return {
    id: user.id,
    name: user.studentProfile?.name ?? user.teacherProfile?.name ?? user.email,
    email: user.email,
    role: user.role.shortCode,
    roleName: user.role.name,
    campusId: user.campusId,
    isCrossCampus: user.role.isCrossCampus,
    mustChangePassword: user.mustChangePassword,
  };
}

async function issueTokenPair(user, req) {
  const accessToken = signAccessToken(user);
  const rawRefreshToken = generateRefreshToken();
  const created = await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashRefreshToken(rawRefreshToken),
      expiresAt: refreshExpiryDate(),
      ipAddress: req?.ip ?? null,
      userAgent: req?.get?.("user-agent") ?? null,
    },
  });
  return { accessToken, refreshToken: rawRefreshToken, refreshTokenId: created.id };
}

async function login({ email, password }, req) {
  const user = await prisma.user.findUnique({ where: { email }, ...userWithRole });
  // Same generic error whether the email doesn't exist or the password is
  // wrong — never let a client distinguish "unknown account" from "wrong
  // password" (account enumeration).
  const genericError = () => AppError.unauthorized("Invalid email or password.");

  if (!user) throw genericError();
  if (user.status !== "ACTIVE") throw AppError.forbidden("This account has been suspended.");

  const passwordOk = await verifyPassword(password, user.passwordHash);
  if (!passwordOk) throw genericError();

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const tokens = await issueTokenPair(user, req);

  await writeAuditLog({ actorUserId: user.id, action: "LOGIN", entityType: "User", entityId: user.id, req });

  return { ...tokens, user: toSessionUser(user) };
}

async function refresh(refreshToken, req) {
  const tokenHash = hashRefreshToken(refreshToken);
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });

  // Replay of an ALREADY-ROTATED token: the legitimate client moved on to
  // the replacement, so whoever is presenting the old one again is almost
  // certainly holding stolen credentials. Nuke every live session for the
  // account — revoke all outstanding refresh tokens AND bump tokenVersion
  // (invalidating every access token too) — forcing a fresh login for both
  // the thief and the legitimate user, who must re-authenticate anyway
  // once their credentials are known to be compromised.
  if (stored && stored.revokedAt) {
    await prisma.$transaction([
      prisma.user.update({ where: { id: stored.userId }, data: { tokenVersion: { increment: 1 } } }),
      prisma.refreshToken.updateMany({ where: { userId: stored.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await writeAuditLog({
      actorUserId: stored.userId,
      action: "REFRESH_TOKEN_REPLAY_DETECTED",
      entityType: "User",
      entityId: stored.userId,
      req,
    });
    throw AppError.unauthorized("Your session has expired. Please log in again.");
  }

  if (!stored || stored.expiresAt < new Date()) {
    throw AppError.unauthorized("Your session has expired. Please log in again.");
  }

  const user = await prisma.user.findUnique({ where: { id: stored.userId }, ...userWithRole });
  if (!user || user.status !== "ACTIVE") throw AppError.unauthorized("This account is no longer active.");

  // Rotate: issue the replacement first, then revoke the presented token
  // and link it to its replacement. Reusing an already-rotated token is a
  // signal of theft — since it's revoked immediately below, the check
  // above rejects any replay attempt automatically.
  const tokens = await issueTokenPair(user, req);
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date(), replacedByTokenId: tokens.refreshTokenId },
  });

  return { ...tokens, user: toSessionUser(user) };
}

async function logout(refreshToken) {
  const tokenHash = hashRefreshToken(refreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

async function logoutAll(userId, req) {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  await writeAuditLog({ actorUserId: userId, action: "LOGOUT_ALL", entityType: "User", entityId: userId, req });
}

// ---------------------------------------------------------------------------
// Welcome-email login link + optional first-login password change
// ---------------------------------------------------------------------------

const LOGIN_INVITE_EXPIRY_MS = parseDurationToMs("7d");

/**
 * Generates a single-use "click to log in" link token for a newly-created
 * account's welcome email (see LoginInviteToken in schema.prisma). Only
 * the hash is ever persisted; the raw token is returned once, to be
 * embedded in the email link — same discipline as a refresh token.
 */
async function createLoginInviteToken(userId) {
  const rawToken = generateRefreshToken();
  await prisma.loginInviteToken.create({
    data: {
      userId,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + LOGIN_INVITE_EXPIRY_MS),
    },
  });
  return rawToken;
}

/**
 * Redeems a welcome-email login link — validated exactly like refresh()
 * validates a refresh token (missing/expired/already-consumed all
 * rejected the same way), marked consumed so it can never be replayed,
 * then logs the user in for real via the same issueTokenPair + audit-log
 * tail as login().
 */
async function consumeLoginInviteToken(rawToken, req) {
  const tokenHash = hashToken(rawToken);
  const stored = await prisma.loginInviteToken.findUnique({ where: { tokenHash } });

  if (!stored || stored.consumedAt || stored.expiresAt < new Date()) {
    throw AppError.unauthorized("This login link is invalid or has expired. Please log in with your email and password.");
  }

  const user = await prisma.user.findUnique({ where: { id: stored.userId }, ...userWithRole });
  if (!user || user.status !== "ACTIVE") throw AppError.unauthorized("This account is no longer active.");

  await prisma.loginInviteToken.update({ where: { id: stored.id }, data: { consumedAt: new Date() } });

  const tokens = await issueTokenPair(user, req);
  await writeAuditLog({ actorUserId: user.id, action: "MAGIC_LOGIN", entityType: "User", entityId: user.id, req });

  return { ...tokens, user: toSessionUser(user) };
}

/**
 * The optional "set a new password" step after a first login (magic-link
 * or manual) while mustChangePassword is still true — mirrors
 * resetPassword's tokenVersion bump + refresh-token revocation (every
 * OTHER outstanding session is logged out by a password change), but this
 * one is an authenticated action for the user's own current session, so
 * it immediately re-issues a fresh token pair for THAT session —
 * otherwise the tokenVersion bump below would invalidate the very cookies
 * this request just used.
 */
async function changePassword(userId, newPassword, req, { currentPassword } = {}) {
  // A bare session cookie must never be enough to reset the account's
  // password: anyone who briefly gets hold of an unlocked, logged-in
  // browser (or a stolen access token) could otherwise silently take over
  // the account permanently. Exception: the FIRST-login flow
  // (mustChangePassword still true) — the session was just established via
  // a single-use, 7-day welcome-email link or the emailed temp password,
  // and there is no user-chosen password to re-verify yet.
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw AppError.unauthorized("This account is no longer active.");
  if (!user.mustChangePassword) {
    if (!currentPassword) {
      throw AppError.badRequest("Enter your current password to change it.");
    }
    const currentPasswordOk = await verifyPassword(currentPassword, user.passwordHash);
    if (!currentPasswordOk) {
      throw AppError.unauthorized("Current password is incorrect.");
    }
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false, tokenVersion: { increment: 1 } },
    }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  await writeAuditLog({ actorUserId: userId, action: "CHANGE_PASSWORD", entityType: "User", entityId: userId, req });

  const updatedUser = await prisma.user.findUnique({ where: { id: userId }, ...userWithRole });
  const tokens = await issueTokenPair(updatedUser, req);
  return { ...tokens, user: toSessionUser(updatedUser) };
}

/** The "keep my current password" path — just clears the first-login
 * prompt flag, no password or session impact at all. */
async function acknowledgePasswordChange(userId) {
  const user = await prisma.user.update({ where: { id: userId }, data: { mustChangePassword: false }, ...userWithRole });
  return toSessionUser(user);
}

async function requestPasswordRecovery({ email }, req) {
  const user = await prisma.user.findUnique({ where: { email } });
  // Always succeed from the caller's perspective, whether or not the email
  // exists, to avoid leaking which emails have accounts.
  if (!user) return;

  const otp = generateOtp();
  const otpHash = await hashPassword(otp);
  await prisma.passwordResetOtp.create({
    data: {
      userId: user.id,
      otpHash,
      expiresAt: new Date(Date.now() + env.OTP_EXPIRES_IN_MINUTES * 60_000),
    },
  });
  // Audit every recovery request against the TARGET account (never the
  // caller — there isn't one, that's the point of the flow) so repeated
  // reset attempts against a specific account are visible later.
  await writeAuditLog({ action: "PASSWORD_RECOVERY_REQUESTED", entityType: "User", entityId: user.id, req });

  // The OTP travels ONLY to the notification channel (email/SMS) once one
  // is wired up. It is deliberately NOT in this return value's contract
  // for the client — the controller may attach it to the response in
  // non-production only (see auth.controller.js#recover). Returning it
  // here keeps the not-yet-chosen provider integration a one-liner.
  return { otp, userId: user.id };
}

async function verifyOtp({ email, otp }) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw AppError.badRequest("Invalid or expired code.");

  const candidate = await prisma.passwordResetOtp.findFirst({
    where: { userId: user.id, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!candidate) throw AppError.badRequest("Invalid or expired code.");

  if (candidate.attempts >= 5) throw AppError.badRequest("Too many attempts. Request a new code.");

  const otpOk = await verifyPassword(otp, candidate.otpHash);
  if (!otpOk) {
    await prisma.passwordResetOtp.update({ where: { id: candidate.id }, data: { attempts: { increment: 1 } } });
    throw AppError.badRequest("Invalid or expired code.");
  }

  await prisma.passwordResetOtp.update({ where: { id: candidate.id }, data: { consumedAt: new Date() } });

  // Short-lived reset token proving OTP verification succeeded, so
  // reset-password can be a separate, stateless call.
  return { resetToken: signResetToken(user.id) };
}

async function resetPassword({ resetToken, newPassword }, req) {
  let payload;
  try {
    payload = verifyResetToken(resetToken);
  } catch {
    throw AppError.badRequest("This reset link has expired. Please request a new code.");
  }
  const userId = payload.sub;

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false, tokenVersion: { increment: 1 } },
    }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  await writeAuditLog({ actorUserId: userId, action: "PASSWORD_RESET", entityType: "User", entityId: userId, req });
}

module.exports = {
  toSessionUser,
  login,
  refresh,
  logout,
  logoutAll,
  createLoginInviteToken,
  consumeLoginInviteToken,
  changePassword,
  acknowledgePasswordChange,
  requestPasswordRecovery,
  verifyOtp,
  resetPassword,
};
