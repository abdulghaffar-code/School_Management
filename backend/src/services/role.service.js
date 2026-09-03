const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { invalidateRoleCache } = require("./permission.service");
const { writeAuditLog } = require("./audit.service");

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
  return modules.map((m) => ({ key: m.key, label: m.label, description: m.description, parentModuleKey: m.parentModuleKey }));
}

async function createRole(input, actorUserId, req) {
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
    await tx.role.update({
      where: { id },
      data: {
        name: input.name,
        description: input.description,
        departmentId: input.departmentId,
        reportsToRoleId: input.reportsToRoleId,
        ...(input.permissions ? { permissionsVersion: { increment: 1 } } : {}),
      },
    });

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

module.exports = { listRoles, getRoleById, createRole, updateRole, deleteRole, listPermissionModules, serializeRole };
