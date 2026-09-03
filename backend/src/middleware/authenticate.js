const { prisma } = require("../config/prisma");
const { verifyAccessToken } = require("../utils/tokens");
const { AppError } = require("../utils/appError");
const { asyncHandler } = require("../utils/asyncHandler");

/**
 * Verifies the access JWT and loads the current user + role onto
 * `req.user`. Also checks `tokenVersion` against the live DB value so a
 * logout-all or password reset immediately invalidates every outstanding
 * access token, not just future ones issued after the bump — a bare
 * stateless-JWT design can't do this, which is why tokenVersion exists.
 *
 * Reads the token from the httpOnly `accessToken` cookie (see
 * utils/cookies.js) — never from an Authorization header or a
 * client-readable store. This is a full cutover, not a dual-mode fallback:
 * accepting a header too would leave the insecure localStorage/header path
 * usable and defeat the point of moving tokens into httpOnly cookies.
 */
const authenticate = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.accessToken;
  if (!token) {
    throw AppError.unauthorized("An access token is required.");
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw AppError.unauthorized("Your session has expired. Please log in again.");
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: {
      role: true,
      // Lightweight — just the id, used by ownership checks (e.g. a
      // teacher marking attendance only for their own assigned classes).
      teacherProfile: { select: { id: true } },
      studentProfile: { select: { id: true } },
    },
  });

  if (!user || user.status !== "ACTIVE") {
    throw AppError.unauthorized("This account is no longer active.");
  }
  if (user.tokenVersion !== payload.tokenVersion) {
    throw AppError.unauthorized("Your session has expired. Please log in again.");
  }

  req.user = user;
  next();
});

module.exports = { authenticate };
