const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { env } = require("../config/env");

/**
 * Access token: short-lived (15 min default), deliberately does NOT embed
 * permission booleans — every protected route re-checks RolePermission
 * server-side on each request (see middleware/authorize.js). Embedding a
 * cached-at-login snapshot of permissions would let a just-revoked
 * permission remain usable until the token naturally expired.
 */
function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      roleId: user.roleId,
      roleShortCode: user.role.shortCode,
      campusId: user.campusId,
      tokenVersion: user.tokenVersion,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN },
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET);
}

/**
 * Refresh tokens are opaque random values, not JWTs — the raw value is
 * only ever handed to the client, never stored. Only its SHA-256 hash is
 * persisted (RefreshToken.tokenHash), so a leaked database can't be used
 * to forge sessions.
 */
function generateRefreshToken() {
  return crypto.randomBytes(48).toString("hex");
}

function hashRefreshToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function refreshExpiryDate() {
  const ms = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN);
  return new Date(Date.now() + ms);
}

/** Minimal duration parser for strings like "30d", "15m", "7h" — avoids
 * pulling in a whole date-math dependency for one conversion. */
function parseDurationToMs(input) {
  const match = /^(\d+)\s*(ms|s|m|h|d)$/.exec(input.trim());
  if (!match) throw new Error(`Invalid duration string: "${input}"`);
  const value = Number(match[1]);
  const unit = match[2];
  const unitMs = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return value * unitMs[unit];
}

/**
 * Short-lived (10 min), single-purpose token proving OTP verification
 * succeeded, so POST /api/auth/reset-password can be a separate stateless
 * call without re-sending the OTP.
 */
function signResetToken(userId) {
  return jwt.sign({ sub: userId, purpose: "password-reset" }, env.JWT_ACCESS_SECRET, { expiresIn: "10m" });
}

function verifyResetToken(token) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
  if (payload.purpose !== "password-reset") {
    throw new Error("Token is not a valid password-reset token.");
  }
  return payload;
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  // Same SHA-256 hash, exported under a neutral name for opaque tokens
  // that aren't refresh tokens (e.g. LoginInviteToken) — reading
  // `hashToken(inviteToken)` shouldn't imply it's a refresh token.
  hashToken: hashRefreshToken,
  refreshExpiryDate,
  signResetToken,
  verifyResetToken,
  parseDurationToMs,
};
