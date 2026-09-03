const bcrypt = require("bcrypt");
const crypto = require("crypto");
const { env } = require("../config/env");

/** Characters chosen to exclude visually ambiguous ones (I/O/l/1/0). */
const TEMP_PASSWORD_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const TEMP_PASSWORD_LOWER = "abcdefghijkmnopqrstuvwxyz";
const TEMP_PASSWORD_DIGITS = "23456789";
const TEMP_PASSWORD_SYMBOLS = "!@#$%*";

function hashPassword(plain) {
  return bcrypt.hash(plain, env.BCRYPT_SALT_ROUNDS);
}

function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

function secureRandomIndex(max) {
  // crypto.randomInt is unbiased and cryptographically strong, unlike
  // Math.random() (which the frontend mock used and explicitly flagged as
  // not suitable for anything real).
  return crypto.randomInt(0, max);
}

function pick(charset) {
  return charset[secureRandomIndex(charset.length)];
}

/**
 * Generates a secure, human-typeable temporary password for a newly
 * created portal account (student, parent, or teacher login), returned to
 * the admin exactly once. Structurally similar to the frontend's mock
 * generator (for a familiar look) but backed by crypto.randomInt instead
 * of Math.random().
 */
function generateTempPassword() {
  const chars = [
    "E", "w", "e",
    pick(TEMP_PASSWORD_UPPER),
    pick(TEMP_PASSWORD_LOWER),
    pick(TEMP_PASSWORD_LOWER),
    pick(TEMP_PASSWORD_DIGITS),
    pick(TEMP_PASSWORD_DIGITS),
    pick(TEMP_PASSWORD_SYMBOLS),
  ];
  return chars.join("");
}

/** Generates a 6-digit numeric OTP for password recovery. */
function generateOtp() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

module.exports = { hashPassword, verifyPassword, generateTempPassword, generateOtp };
