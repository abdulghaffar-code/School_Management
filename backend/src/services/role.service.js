const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { invalidateRoleCache } = require("./permission.service");
const { writeAuditLog } = require("./audit.service");
const { permissionCapabilities } = require("../constants/permissionCapabilities");
const { roleHasPermission } = require("./permission.service");
const { publishDataChanged } = require("../realtime/bus");

function serializeRole(role) {
  return {
    id: role.id,
    name: role.name,
    shortCode: role.shortCode,
    description: role.description,
    builtIn: role.builtIn,
    isCrossCampus: role.isCrossCampus,
    departmentId: role.departmentId,
    reportsToRoleId: role.reportsToRoleId,
    userCount: role._count?.users ?? 0,
    permissionsVersion: role.permissionsVersion,
    permissions: role.permissions.map((p) => ({
      module: p.moduleKey,
      label: p.module.label,
      description: p.module.description,
      parentModuleKey: p.module.parentModuleKey,
      view: p.view,
      create: p.create,
      edit: p.edit,
      delete: p.delete,
      locked: p.locked,
      ...permissionCapabilities(p.moduleKey),
    })),
  };
}

const roleInclude = {
  permissions: { include: { module: true } },
  _count: { select: { users: true } },
};

async function listRoles() {
  const roles = await prisma.role.findMany({ include: roleInclude, orderBy: { createdAt: "asc" } });
  return roles.map(serializeRole);
}

async function getRoleById(id) {
  const role = await prisma.role.findUnique({ where: { id }, include: roleInclude });
  if (!role) throw AppError.notFound("Role not found.");
  return serializeRole(role);
}

/** The real permission-module catalog — every module a role's permission
 * grid could ever cover, independent of any one role's current values.
 * Backs the "Assign New Role" wizard's permission step, which previously
 * showed fictional module names that didn't correspond to anything the
 * backend actually checks. */
async function listPermissionModules() {
  const modules = await prisma.permissionModule.findMany({ orderBy: { key: "asc" } });
  return modules.map((m) => ({ key: m.key, label: m.label, description: m.description, parentModuleKey: m.parentModuleKey, ...permissionCapabilities(m.key) }));
}

async function validateRoleInput(input, req, id) {
  if (input.reportsToRoleId) {
    const seen = new Set(id ? [id] : []);
    let next = input.reportsToRoleId;
    while (next) {
      if (seen.has(next)) throw AppError.badRequest("Reporting hierarchy cannot contain a cycle.");
      seen.add(next);
      const parent = await prisma.role.findUnique({ where: { id: next } });
      if (!parent) throw AppError.badRequest("Reporting role does not exist.");
      next = parent.reportsToRoleId;
    }
  }
  const seen = new Set();
  const validModules = input.permissions?.length ? new Set((await prisma.permissionModule.findMany({ select: { key: true } })).map((module) => module.key)) : new Set();
  for (const row of input.permissions || []) {
    if (seen.has(row.moduleKey)) throw AppError.badRequest("Duplicate permission module.");
    seen.add(row.moduleKey);
    if (!validModules.has(row.moduleKey)) throw AppError.badRequest("Unknown permission module.");
    for (const action of ["view", "create", "edit", "delete"]) {
      if (row[action] && !req.user.role.isCrossCampus && !await roleHasPermission(req.user.role, row.moduleKey, action)) throw AppError.forbidden("You cannot grant permissions beyond your own.");
    }
  }
}

async function createRole(input, actorUserId, req) {
  await validateRoleInput(input, req);
  const modules = await prisma.permissionModule.findMany();
  const validModuleKeys = new Set(modules.map((m) => m.key));
  for (const row of input.permissions) {
    if (!validModuleKeys.has(row.moduleKey)) {
      throw AppError.badRequest(`Unknown permission module "${row.moduleKey}".`);
    }
  }

  const role = await prisma.role.create({
    data: {
      name: input.name,
      shortCode: input.shortCode,
      description: input.description,
      departmentId: input.departmentId ?? null,
      reportsToRoleId: input.reportsToRoleId ?? null,
      permissions: {
        create: input.permissions.map((row) => ({
          moduleKey: row.moduleKey,
          view: row.view,
          create: row.create,
          edit: row.edit,
          delete: row.delete,
          // A newly created role never starts with a locked permission —
          // locking is reserved for built-in roles seeded by the system
          // (e.g. "settings" for non-super-admin roles).
          locked: false,
        })),
      },
    },
    include: roleInclude,
  });

  await writeAuditLog({ actorUserId, action: "CREATE_ROLE", entityType: "Role", entityId: role.id, afterData: input, req });
  return serializeRole(role);
}

async function updateRole(id, input, actorUserId, req) {
  const existing = await prisma.role.findUnique({ where: { id }, include: roleInclude });
  if (!existing) throw AppError.notFound("Role not found.");
  if (existing.isCrossCampus) throw AppError.forbidden("The Super Admin role cannot be changed.");
  await validateRoleInput(input, req, id);

  if (input.permissions) {
    const existingByModule = new Map(existing.permissions.map((p) => [p.moduleKey, p]));
    for (const row of input.permissions) {
      const current = existingByModule.get(row.moduleKey);
      // Locked permission rows are server-enforced immutable, regardless
      // of what the client sends — this is what makes "locked" a real
      // guarantee rather than a UI-only hint.
      if (current?.locked) {
        throw AppError.forbidden(`The "${row.moduleKey}" permission is locked and cannot be changed for this role.`);
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    const result = await tx.role.updateMany({
      where: { id, ...(input.expectedVersion !== undefined ? { permissionsVersion: input.expectedVersion } : {}) },
      data: {
        name: input.name,
        description: input.description,
        departmentId: input.departmentId,
        reportsToRoleId: input.reportsToRoleId,
        permissionsVersion: { increment: 1 },
      },
    });
    if (!result.count) throw AppError.conflict("This role changed in another session. Reload it before saving.");

    if (input.permissions) {
      for (const row of input.permissions) {
        await tx.rolePermission.upsert({
          where: { roleId_moduleKey: { roleId: id, moduleKey: row.moduleKey } },
          create: { roleId: id, moduleKey: row.moduleKey, view: row.view, create: row.create, edit: row.edit, delete: row.delete },
          update: { view: row.view, create: row.create, edit: row.edit, delete: row.delete },
        });
      }
    }
  });

  invalidateRoleCache(id);
  publishDataChanged("Role", "update");
  await writeAuditLog({ actorUserId, action: "UPDATE_ROLE", entityType: "Role", entityId: id, beforeData: serializeRole(existing), afterData: input, req });

  return getRoleById(id);
}

async function deleteRole(id, actorUserId, req) {
  const role = await prisma.role.findUnique({ where: { id }, include: { _count: { select: { users: true } } } });
  if (!role) throw AppError.notFound("Role not found.");
  if (role.builtIn) throw AppError.forbidden("Built-in roles cannot be deleted.");
  if (role._count.users > 0) throw AppError.conflict("This role still has users assigned to it.");

  await prisma.role.delete({ where: { id } });
  invalidateRoleCache(id);
  await writeAuditLog({ actorUserId, action: "DELETE_ROLE", entityType: "Role", entityId: id, req });
}

async function updatePermissionsBatch(input, actorUserId, req) {
  const ids = input.roles.map((r) => r.roleId);
  if (new Set(ids).size !== ids.length) throw AppError.badRequest("Duplicate role in save request.");
  for (const row of input.roles) await validateRoleInput(row, req);
  const result = await prisma.$transaction(async (tx) => {
    const updated = [];
    for (const row of input.roles) {
      const existing = await tx.role.findUnique({ where: { id: row.roleId }, include: roleInclude });
      if (!existing) throw AppError.notFound("Role no longer exists. Reload roles.");
      if (existing.isCrossCampus) throw AppError.forbidden("Super Admin permissions cannot be changed.");
      if (row.permissions.some((p) => existing.permissions.some((old) => old.moduleKey === p.moduleKey && old.locked))) throw AppError.forbidden("Locked permissions cannot be changed.");
      const changed = await tx.role.updateMany({ where: { id: row.roleId, permissionsVersion: row.expectedVersion }, data: { permissionsVersion: { increment: 1 } } });
      if (!changed.count) throw AppError.conflict(`${existing.name} changed in another session. Discard and reload before saving. No roles were saved.`);
      for (const permission of row.permissions) {
        const { moduleKey, ...values } = permission;
        await tx.rolePermission.upsert({ where: { roleId_moduleKey: { roleId: row.roleId, moduleKey } }, create: { roleId: row.roleId, moduleKey, ...values }, update: values });
      }
      await tx.auditLog.create({ data: { actorUserId, action: "UPDATE_ROLE", entityType: "Role", entityId: row.roleId, beforeData: serializeRole(existing), afterData: row, ipAddress: req.ip ?? null, userAgent: req.get?.("user-agent") ?? null } });
      updated.push(serializeRole(await tx.role.findUnique({ where: { id: row.roleId }, include: roleInclude })));
    }
    return updated;
  }, { timeout: 30000 });
  ids.forEach(invalidateRoleCache);
  // Prisma's write notifications can precede a transaction commit. Notify
  // once more after commit so other sessions read the new permission version.
  publishDataChanged("Role", "updateMany");
  return result;
}

module.exports = { listRoles, getRoleById, createRole, updateRole, deleteRole, listPermissionModules, serializeRole, updatePermissionsBatch };
