const authService = require("../services/auth.service");
const { prisma } = require("../config/prisma");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");
const { AppError } = require("../utils/appError");
const { setAuthCookies, clearAuthCookies } = require("../utils/cookies");
const { env } = require("../config/env");

const login = asyncHandler(async (req, res) => {
  const { accessToken, refreshToken, user } = await authService.login(req.body, req);
  setAuthCookies(res, { accessToken, refreshToken });
  // Tokens never appear in the JSON body either — httpOnly cookies are the
  // only place they exist, so no script on the page can ever read them.
  sendSuccess(res, 200, { user });
});

const refresh = asyncHandler(async (req, res) => {
  const presentedRefreshToken = req.cookies?.refreshToken;
  if (!presentedRefreshToken) {
    throw AppError.unauthorized("Your session has expired. Please log in again.");
  }
  const { accessToken, refreshToken, user } = await authService.refresh(presentedRefreshToken, req);
  setAuthCookies(res, { accessToken, refreshToken });
  sendSuccess(res, 200, { user });
});

const logout = asyncHandler(async (req, res) => {
  const presentedRefreshToken = req.cookies?.refreshToken;
  if (presentedRefreshToken) {
    await authService.logout(presentedRefreshToken);
  }
  clearAuthCookies(res);
  sendSuccess(res, 200, { loggedOut: true });
});

const logoutAll = asyncHandler(async (req, res) => {
  await authService.logoutAll(req.user.id, req);
  sendSuccess(res, 200, { loggedOut: true });
});

const magicLogin = asyncHandler(async (req, res) => {
  const { accessToken, refreshToken, user } = await authService.consumeLoginInviteToken(req.body.token, req);
  setAuthCookies(res, { accessToken, refreshToken });
  sendSuccess(res, 200, { user });
});

const changePassword = asyncHandler(async (req, res) => {
  const { accessToken, refreshToken, user } = await authService.changePassword(req.user.id, req.body.newPassword, req, req.body);
  // The password change bumps tokenVersion (logging out every OTHER
  // session), so this request's own cookies must be replaced with the
  // freshly re-issued pair or this very session would be logged out too.
  setAuthCookies(res, { accessToken, refreshToken });
  sendSuccess(res, 200, { user });
});

const acknowledgePassword = asyncHandler(async (req, res) => {
  const user = await authService.acknowledgePasswordChange(req.user.id);
  sendSuccess(res, 200, { user });
});

const recover = asyncHandler(async (req, res) => {
  const result = await authService.requestPasswordRecovery(req.body, req);
  // The OTP must never reach the client: anyone could request a reset for
  // ANY account (super admin included) and read its code straight out of
  // this response — a complete account-takeover primitive. It is surfaced
  // ONLY in non-production (where no email provider is configured), so the
  // flow stays testable end to end; production gets the same generic
  // "maybe we sent a code" response whether or not the account exists,
  // and delivery goes through the email channel instead.
  const isProduction = env.NODE_ENV === "production";
  sendSuccess(res, 200, {
    message: "If an account exists for this email, a verification code has been sent.",
    ...(result?.otp && !isProduction ? { devOtp: result.otp } : {}),
  });
});

const verifyOtp = asyncHandler(async (req, res) => {
  const { resetToken } = await authService.verifyOtp(req.body);
  sendSuccess(res, 200, { resetToken });
});

const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPassword(req.body, req);
  sendSuccess(res, 200, { message: "Password has been reset. Please log in with your new password." });
});

const me = asyncHandler(async (req, res) => {
  // Fetched fresh with profile relations (not on `authenticate`'s leaner
  // load, which every request pays for) purely to resolve the display name.
  const fullUser = await prisma.user.findUnique({
    where: { id: req.user.id },
    include: { role: true, studentProfile: { select: { name: true } }, teacherProfile: { select: { name: true } } },
  });
  sendSuccess(res, 200, { user: authService.toSessionUser(fullUser) });
});

const permissions = asyncHandler(async (req, res) => {
  const rows = await prisma.rolePermission.findMany({
    where: { roleId: req.user.role.id },
    select: { moduleKey: true, view: true, create: true, edit: true, delete: true },
  });
  sendSuccess(res, 200, { role: req.user.role.shortCode, isCrossCampus: req.user.role.isCrossCampus, permissions: rows });
});

module.exports = {
  login,
  refresh,
  logout,
  logoutAll,
  magicLogin,
  changePassword,
  acknowledgePassword,
  recover,
  verifyOtp,
  resetPassword,
  me,
  permissions,
};
