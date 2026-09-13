const test = require("node:test");
const assert = require("node:assert/strict");
// Isolated service tests: no credentials, network, or school records are used.
const roles = { admin: { id: "admin", isCrossCampus: true }, staff: { id: "staff", isCrossCampus: false } };
let grants = [];
let targetPermissions = [];
const prisma = {
  role: { findUnique: async ({ where }) => roles[where.id] },
  rolePermission: { findMany: async ({ where }) => where.roleId === "actor" ? grants : targetPermissions },
  permissionModule: { findUnique: async ({ where }) => ({ key: where.key }) },
};
require.cache[require.resolve("../src/config/prisma")] = { exports: { prisma } };
const { assertCanAssignRole } = require("../src/services/roleAssignment.service");
const { invalidateRoleCache, roleHasPermission } = require("../src/services/permission.service");
const actor = { id: "user", role: { id: "actor", isCrossCampus: false, permissionsVersion: 1 } };
const { permissionCapabilities } = require("../src/constants/permissionCapabilities");
test("staff editor cannot promote an account to super admin", async () => {
  await assert.rejects(assertCanAssignRole(actor, "admin", "staff"), { statusCode: 403 });
});
test("staff editor cannot assign an ordinary role without role-management authority", async () => {
  grants = []; invalidateRoleCache("actor");
  await assert.rejects(assertCanAssignRole(actor, "staff"), { statusCode: 403 });
});
test("unchanged role does not block ordinary profile editing", async () => {
  await assertCanAssignRole(actor, "staff", "staff");
});
test("super admin can assign a valid role", async () => {
  await assertCanAssignRole({ role: roles.admin }, "staff");
});
test("role manager cannot grant permissions beyond their own", async () => {
  grants = ["settings", "settings.rolesAndPermissions"].map((moduleKey) => ({ moduleKey, edit: true }));
  targetPermissions = [{ moduleKey: "fee", delete: true }]; invalidateRoleCache("actor");
  await assert.rejects(assertCanAssignRole(actor, "staff"), { statusCode: 403 });
  targetPermissions = []; await assertCanAssignRole(actor, "staff");
});
test("unknown target is rejected", async () => {
  await assert.rejects(assertCanAssignRole({ role: roles.admin }, "missing"), { statusCode: 400 });
});
test("permission version changes revoke cached access", async () => {
  grants = [{ moduleKey: "fee", view: true }]; invalidateRoleCache("actor");
  assert.equal(await roleHasPermission(actor.role, "fee", "view"), true);
  grants = [{ moduleKey: "fee", view: false }];
  assert.equal(await roleHasPermission({ ...actor.role, permissionsVersion: 2 }, "fee", "view"), false);
});
test("capabilities expose only enforced actions and cross-module dependencies", () => {
  assert.deepEqual(permissionCapabilities("fee.collectPayment").supportedActions, ["create"]);
  assert.deepEqual(permissionCapabilities("students.contactGuardian").dependencies.view, { moduleKey: "messaging", action: "create" });
  assert.deepEqual(permissionCapabilities("reports").supportedActions, ["view"]);
});

test("batch permission save rolls back every role on a stale version", async () => {
  const sample = (id) => ({ id, name: id, permissionsVersion: 1, permissions: [], _count: { users: 0 } });
  let state = { first: sample("first"), second: sample("second") };
  const updates = [];
  prisma.$transaction = async (callback) => {
    const draft = structuredClone(state);
    const tx = {
      role: {
        findUnique: async ({ where }) => draft[where.id],
        updateMany: async ({ where }) => {
          if (draft[where.id].permissionsVersion !== where.permissionsVersion) return { count: 0 };
          draft[where.id].permissionsVersion++; return { count: 1 };
        },
      },
      rolePermission: { upsert: async () => {} },
      auditLog: { create: async ({ data }) => { updates.push(data.entityId); } },
    };
    const result = await callback(tx); state = draft; return result;
  };
  const { updatePermissionsBatch } = require("../src/services/role.service");
  const input = { roles: [{ roleId: "first", expectedVersion: 1, permissions: [] }, { roleId: "second", expectedVersion: 2, permissions: [] }] };
  await assert.rejects(updatePermissionsBatch(input, "admin", { user: { role: roles.admin } }), { statusCode: 409 });
  assert.equal(state.first.permissionsVersion, 1);
  assert.equal(state.second.permissionsVersion, 1);
  input.roles[1].expectedVersion = 1;
  const result = await updatePermissionsBatch(input, "admin", { user: { role: roles.admin } });
  assert.equal(result.length, 2);
  assert.equal(state.first.permissionsVersion, 2);
  assert.equal(state.second.permissionsVersion, 2);
});
