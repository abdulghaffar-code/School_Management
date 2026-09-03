const { prisma } = require("../config/prisma");

/**
 * In-memory permission cache keyed by `${roleId}:${permissionsVersion}`.
 * Role.permissionsVersion is bumped inside the same transaction as any
 * RolePermission write (see role.service.js), so a stale cache entry can
 * never be served — the version bump alone changes the cache key. For a
 * multi-instance deployment, swap this Map for a Redis cache using the
 * same key scheme.
 */
const cache = new Map();

async function getRolePermissions(roleId, permissionsVersion) {
  const cacheKey = `${roleId}:${permissionsVersion}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const rows = await prisma.rolePermission.findMany({ where: { roleId } });
  const byModule = new Map(rows.map((row) => [row.moduleKey, row]));
  cache.set(cacheKey, byModule);
  return byModule;
}

/** Returns true only if the role grants `action` on `moduleKey` and the row is not locked-against-edit for edit/delete actions being attempted as a permission *change* (locked only blocks changing the permission itself, not using it — see role.service.js for that check). */
async function roleHasPermission(role, moduleKey, action) {
  if (role.isCrossCampus) {
    // Cross-campus (super-admin-style) roles still go through PermissionModule
    // validation but are granted every action — avoids needing to seed an
    // explicit "all true" row per module for the bootstrap role.
    const moduleExists = await prisma.permissionModule.findUnique({ where: { key: moduleKey } });
    return !!moduleExists;
  }
  const permissions = await getRolePermissions(role.id, role.permissionsVersion);
  const permission = permissions.get(moduleKey);
  return !!permission && permission[action] === true;
}

function invalidateRoleCache(roleId) {
  for (const key of cache.keys()) {
    if (key.startsWith(`${roleId}:`)) cache.delete(key);
  }
}

module.exports = { roleHasPermission, invalidateRoleCache };
