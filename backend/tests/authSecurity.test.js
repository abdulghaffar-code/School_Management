const test = require("node:test");
const assert = require("node:assert/strict");

// ---------------------------------------------------------------------------
// Isolated service tests for the auth fixes: refresh-token replay handling,
// change-password current-password enforcement, and the /recover OTP-leak
// guard. Prisma is stubbed in-memory; no database, no network.
// ---------------------------------------------------------------------------

let users = {};
let refreshTokens = {}; // tokenHash -> row
let otps = [];
let auditLogs = [];
let transactions = [];

const prisma = {
  user: {
    findUnique: async ({ where }) => {
      if (where.id) return users[where.id] ?? null;
      if (where.email) return Object.values(users).find((u) => u.email === where.email) ?? null;
      return null;
    },
    update: async ({ where, data }) => {
      const u = users[where.id];
      const { tokenVersion, ...rest } = data;
      if (tokenVersion?.increment) u.tokenVersion += tokenVersion.increment;
      Object.assign(u, rest);
      return u;
    },
  },
  refreshToken: {
    findUnique: async ({ where }) => refreshTokens[where.tokenHash] ?? null,
    create: async ({ data }) => {
      const row = { id: `rt-${Object.keys(refreshTokens).length + 1}`, revokedAt: null, ...data };
      refreshTokens[data.tokenHash] = row;
      return row;
    },
    update: async ({ where, data }) => Object.assign(refreshTokens[Object.keys(refreshTokens).find((h) => refreshTokens[h].id === where.id)], data),
    updateMany: async ({ where, data }) => {
      let count = 0;
      for (const row of Object.values(refreshTokens)) {
        if (row.userId === where.userId && (where.revokedAt === null ? !row.revokedAt : true)) {
          Object.assign(row, data);
          count++;
        }
      }
      return { count };
    },
  },
  passwordResetOtp: {
    create: async ({ data }) => {
      otps.push(data);
      return data;
    },
    findFirst: async () => otps.at(-1) ? { ...otps.at(-1), id: "otp-1", attempts: 0 } : null,
    update: async () => {},
  },
  loginInviteToken: { create: async ({ data }) => data, findUnique: async () => null, update: async () => {} },
  $transaction: async (ops) => {
    transactions.push(ops);
    const results = [];
    for (const op of ops) results.push(await op);
    return results;
  },
  auditLog: { create: async ({ data }) => { auditLogs.push(data); return data; } },
};

require.cache[require.resolve("../src/config/prisma")] = { exports: { prisma } };
// Minimal env for auth.service (OTP expiry etc.) — no real secrets needed.
require.cache[require.resolve("../src/config/env")] = {
  exports: { env: { NODE_ENV: "test", OTP_EXPIRES_IN_MINUTES: 10, BCRYPT_SALT_ROUNDS: 10, JWT_ACCESS_SECRET: "test-secret-at-least-16-chars", JWT_ACCESS_EXPIRES_IN: "15m", JWT_REFRESH_EXPIRES_IN: "30d" } },
};

const authService = require("../src/services/auth.service");
const { hashRefreshToken, hashToken } = require("../src/utils/tokens");
const { hashPassword } = require("../src/utils/password");

const fakeReq = { ip: "127.0.0.1", get: () => "test-agent" };

function resetState() {
  users = {};
  refreshTokens = {};
  otps = [];
  auditLogs = [];
  transactions = [];
}

test("replaying an already-rotated refresh token revokes every live session", async () => {
  resetState();
  users["u1"] = { id: "u1", email: "a@x.com", status: "ACTIVE", tokenVersion: 3, passwordHash: await hashPassword("pw12345678"), role: { shortCode: "student", isCrossCampus: false } };
  const tokens1 = await authService.login({ email: "a@x.com", password: "pw12345678" }, fakeReq);
  const tokens2 = await authService.refresh(tokens1.refreshToken, fakeReq); // rotate

  // Replay the ORIGINAL (now rotated-away) token:
  await assert.rejects(() => authService.refresh(tokens1.refreshToken, fakeReq), (err) => err.statusCode === 401);

  // tokenVersion was bumped exactly once (invalidating every access token):
  assert.equal(users["u1"].tokenVersion, 4);
  // The replacement token was revoked too — the whole family is dead:
  const replacementHash = hashRefreshToken(tokens2.refreshToken);
  assert.ok(refreshTokens[replacementHash].revokedAt, "replacement token must be revoked after replay");
  assert.ok(auditLogs.some((l) => l.action === "REFRESH_TOKEN_REPLAY_DETECTED"));
});

test("a token from a revoked family is rejected on subsequent use", async () => {
  resetState();
  users["u1b"] = { id: "u1b", email: "a2@x.com", status: "ACTIVE", tokenVersion: 0, passwordHash: await hashPassword("pw12345678"), role: { shortCode: "student", isCrossCampus: false } };
  const tokens1 = await authService.login({ email: "a2@x.com", password: "pw12345678" }, fakeReq);
  const tokens2 = await authService.refresh(tokens1.refreshToken, fakeReq);
  await assert.rejects(() => authService.refresh(tokens1.refreshToken, fakeReq), (err) => err.statusCode === 401);
  // Even before this second replay attempt, the replacement was already dead:
  await assert.rejects(() => authService.refresh(tokens2.refreshToken, fakeReq), (err) => err.statusCode === 401);
});

test("an unrevoked, unexpired refresh token still refreshes normally", async () => {
  resetState();
  users["u2"] = { id: "u2", email: "b@x.com", status: "ACTIVE", tokenVersion: 0, passwordHash: await hashPassword("pw12345678"), role: { shortCode: "student", isCrossCampus: false } };
  const tokens = await authService.login({ email: "b@x.com", password: "pw12345678" }, fakeReq);
  const rotated = await authService.refresh(tokens.refreshToken, fakeReq);
  assert.ok(rotated.refreshToken && rotated.refreshToken !== tokens.refreshToken);
  assert.equal(users["u2"].tokenVersion, 0); // no paranoia-bump on legitimate rotation
});

test("change-password rejects a session-cookie-only request once first-login is done", async () => {
  resetState();
  users["u3"] = { id: "u3", email: "c@x.com", status: "ACTIVE", tokenVersion: 0, mustChangePassword: false, passwordHash: await hashPassword("pw12345678"), role: { shortCode: "student", isCrossCampus: false } };
  await assert.rejects(
    () => authService.changePassword("u3", "newpassword1", fakeReq),
    (err) => err.statusCode === 400,
  );
  await assert.rejects(
    () => authService.changePassword("u3", "newpassword1", fakeReq, { currentPassword: "wrongpass99" }),
    (err) => err.statusCode === 401,
  );
});

test("change-password succeeds with the correct current password", async () => {
  resetState();
  users["u4"] = { id: "u4", email: "d@x.com", status: "ACTIVE", tokenVersion: 0, mustChangePassword: false, passwordHash: await hashPassword("pw12345678"), role: { shortCode: "student", isCrossCampus: false } };
  const result = await authService.changePassword("u4", "newpassword1", fakeReq, { currentPassword: "pw12345678" });
  assert.ok(result.accessToken);
  assert.equal(users["u4"].mustChangePassword, false);
});

test("first-login change-password needs no current password", async () => {
  resetState();
  users["u5"] = { id: "u5", email: "e@x.com", status: "ACTIVE", tokenVersion: 0, mustChangePassword: true, passwordHash: await hashPassword("temp12345678"), role: { shortCode: "student", isCrossCampus: false } };
  const result = await authService.changePassword("u5", "newpassword1", fakeReq);
  assert.ok(result.accessToken);
});

test("requestPasswordRecovery still returns the OTP for the provider channel (never for the client)", async () => {
  resetState();
  users["u6"] = { id: "u6", email: "f@x.com", status: "ACTIVE", tokenVersion: 0, passwordHash: "x", role: { shortCode: "student", isCrossCampus: false } };
  const result = await authService.requestPasswordRecovery({ email: "f@x.com" }, fakeReq);
  assert.ok(/^[0-9]{6}$/.test(result.otp));
  assert.ok(auditLogs.some((l) => l.action === "PASSWORD_RECOVERY_REQUESTED"));
  // Unknown email: same silent success — no enumeration leak.
  const ghost = await authService.requestPasswordRecovery({ email: "nobody@x.com" }, fakeReq);
  assert.equal(ghost, undefined);
});
