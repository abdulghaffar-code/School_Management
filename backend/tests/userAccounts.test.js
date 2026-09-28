const test = require("node:test");
const assert = require("node:assert/strict");

// ---------------------------------------------------------------------------
// Isolated service tests for the new "add login account" flow (POST /users) —
// the setup that lets a school have MORE THAN ONE Super Admin. Prisma and
// env are stubbed in-memory; no database, no network, no email.
// ---------------------------------------------------------------------------

const roles = {
  admin: { id: "admin", name: "Super Admin", shortCode: "super_admin", isCrossCampus: true },
  staff: { id: "staff", name: "Accountant", shortCode: "accountant", isCrossCampus: false },
};
let grants = []; // rolePermission rows for the ACTOR role (role manager tests)
let usersByEmail = {};
let auditLogs = [];
let createdEmails = [];

const campuses = { "campus-1": { id: "campus-1", name: "Main Campus" } };

const prisma = {
  role: { findUnique: async ({ where }) => roles[where.id] ?? null },
  rolePermission: { findMany: async ({ where }) => (where.roleId === "actor" ? grants : []) },
  permissionModule: { findUnique: async ({ where }) => ({ key: where.key }) },
  campus: { findUnique: async ({ where }) => campuses[where.id] ?? null },
  user: {
    findUnique: async ({ where }) => (where.email ? usersByEmail[where.email] ?? null : null),
    create: async ({ data }) => {
      const user = {
        id: `u-${Object.keys(usersByEmail).length + 1}`,
        status: "ACTIVE",
        lastLoginAt: null,
        createdAt: new Date(),
        ...data,
        role: roles[data.roleId],
      };
      usersByEmail[data.email] = user;
      return user;
    },
  },
  auditLog: { create: async ({ data }) => { auditLogs.push(data); return data; } },
  loginInviteToken: { create: async ({ data }) => data },
  // Welcome email is fire-and-forget in the service — the test only needs
  // the writes it performs before returning not to blow up.
  refreshToken: { create: async ({ data }) => data, update: async () => {}, updateMany: async () => {} },
  $transaction: async (ops) => {
    const results = [];
    for (const op of ops) results.push(await op);
    return results;
  },
};

require.cache[require.resolve("../src/config/prisma")] = { exports: { prisma } };
require.cache[require.resolve("../src/config/env")] = {
  exports: {
    env: {
      NODE_ENV: "test",
      OTP_EXPIRES_IN_MINUTES: 10,
      BCRYPT_SALT_ROUNDS: 10,
      JWT_ACCESS_SECRET: "test-secret-at-least-16-chars",
      JWT_ACCESS_EXPIRES_IN: "15m",
      JWT_REFRESH_EXPIRES_IN: "30d",
      FRONTEND_URL: "http://localhost:3000",
    },
  },
};

const { createUserAccount } = require("../src/services/user.service");
const { invalidateRoleCache } = require("../src/services/permission.service");

const fakeReq = { ip: "127.0.0.1", get: () => "test-agent" };
const superActor = { id: "sa-1", role: { id: "admin", isCrossCampus: true, permissionsVersion: 1 } };
const campusActor = { id: "mgr-1", role: { id: "actor", isCrossCampus: false, permissionsVersion: 1 } };

test("super admin can create a second super admin account", async () => {
  const result = await createUserAccount(
    { email: "admin2@ewe.edu", roleId: "admin" },
    superActor,
    fakeReq,
    null,
  );

  assert.equal(result.user.role, "super_admin");
  assert.equal(result.credentials.length, 1);
  assert.equal(result.credentials[0].email, "admin2@ewe.edu");
  // Temp password is real, non-empty, and returned exactly once.
  assert.ok(result.credentials[0].password.length >= 8);
  // Cross-campus target role ignores campus entirely — "All Campuses".
  assert.equal(usersByEmail["admin2@ewe.edu"].campusId, null);
  assert.equal(usersByEmail["admin2@ewe.edu"].roleId, "admin");
  // First login must force a password change.
  assert.equal(usersByEmail["admin2@ewe.edu"].mustChangePassword, true);
  // Password is hashed, never stored in clear.
  assert.notEqual(usersByEmail["admin2@ewe.edu"].passwordHash, result.credentials[0].password);
  assert.ok(auditLogs.some((log) => log.action === "CREATE_USER_ACCOUNT"));
});

test("duplicate email is rejected with 409", async () => {
  await assert.rejects(
    createUserAccount({ email: "admin2@ewe.edu", roleId: "admin" }, superActor, fakeReq, null),
    { statusCode: 409 },
  );
});

test("campus-scoped admin cannot mint a super admin", async () => {
  grants = [];
  invalidateRoleCache("actor");
  await assert.rejects(
    createUserAccount({ email: "evil@ewe.edu", roleId: "admin" }, campusActor, fakeReq, "campus-1"),
    { statusCode: 403 },
  );
  assert.equal(usersByEmail["evil@ewe.edu"], undefined);
});

test("campus-scoped target role requires a campus", async () => {
  // Cross-campus actor with no scope and no explicit campusId → useless
  // account (scopeCampus would reject every request it makes).
  await assert.rejects(
    createUserAccount({ email: "nobody@ewe.edu", roleId: "staff" }, superActor, fakeReq, null),
    { statusCode: 400 },
  );
});

test("campus-scoped actor's own scope is applied to the new account", async () => {
  grants = [
    { moduleKey: "settings", edit: true },
    { moduleKey: "settings.rolesAndPermissions", edit: true },
  ];
  invalidateRoleCache("actor");
  // staff role has no permission rows in this stub, so the "beyond your
  // own permissions" loop passes trivially.
  const result = await createUserAccount(
    { email: "acct@ewe.edu", roleId: "staff" },
    campusActor,
    fakeReq,
    "campus-1",
  );
  assert.equal(result.user.role, "accountant");
  assert.equal(usersByEmail["acct@ewe.edu"].campusId, "campus-1");
});

test("unknown role is rejected with 400", async () => {
  await assert.rejects(
    createUserAccount({ email: "ghost@ewe.edu", roleId: "missing" }, superActor, fakeReq, null),
    { statusCode: 400 },
  );
});
