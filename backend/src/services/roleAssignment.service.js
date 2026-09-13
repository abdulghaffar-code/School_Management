const { prisma } = require("../config/prisma");
const { roleHasPermission } = require("./permission.service");
const { AppError } = require("../utils/appError");

// Editing a staff profile must never implicitly grant control of accounts.
async function assertCanAssignRole(actor, targetRoleId, currentRoleId) {
  if (targetRoleId === currentRoleId) return;
  if (!actor) throw AppError.unauthorized();
  const target = await prisma.role.findUnique({ where: { id: targetRoleId } });
  if (!target) throw AppError.badRequest("Selected role does not exist.");
  if (actor.role.isCrossCampus) return;
  if (target.isCrossCampus || currentRoleId && (await prisma.role.findUnique({ where: { id: currentRoleId } }))?.isCrossCampus) {
    throw AppError.forbidden("Only a Super Admin can assign or change a Super Admin account.");
  }
  for (const key of ["settings", "settings.rolesAndPermissions"]) {
    if (!await roleHasPermission(actor.role, key, "edit")) throw AppError.forbidden("Role assignment requires Role and Permissions edit access.");
  }
  const rows = await prisma.rolePermission.findMany({ where: { roleId: targetRoleId } });
  for (const row of rows) for (const action of ["view", "create", "edit", "delete"]) {
    if (row[action] && !await roleHasPermission(actor.role, row.moduleKey, action)) {
      throw AppError.forbidden("You cannot assign a role with permissions beyond your own.");
    }
  }
}
module.exports = { assertCanAssignRole };
