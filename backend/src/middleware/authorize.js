const { roleHasPermission } = require("../services/permission.service");
const { AppError } = require("../utils/appError");
const { asyncHandler } = require("../utils/asyncHandler");

/**
 * requirePermission(moduleKey, action) — factory returning middleware that
 * checks the current user's role against RolePermission server-side.
 * Never trusts anything the client claims about its own role or
 * permissions (PROJECT_RULES.md §4/§18) — must run after `authenticate`.
 */
function requirePermission(moduleKey, action) {
  return asyncHandler(async (req, res, next) => {
    if (!req.user) throw AppError.unauthorized();
    const allowed = await roleHasPermission(req.user.role, moduleKey, action);
    if (!allowed) {
      throw AppError.forbidden(`Your role does not have "${action}" access to "${moduleKey}".`);
    }
    next();
  });
}

module.exports = { requirePermission };
