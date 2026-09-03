const { AppError } = require("../utils/appError");

/**
 * Attaches `req.campusScope`:
 *   - `null` for cross-campus roles (super-admin-style) — no restriction.
 *   - the user's own campusId otherwise.
 *
 * Also rejects any request whose body explicitly names a different
 * `campusId` than the caller's own scope, so a non-cross-campus admin can
 * never write a resource into another campus by tampering with the
 * payload (PROJECT_RULES.md §5: never accept a campus/tenant id from the
 * client without validating access).
 *
 * Services must use `req.campusScope` to filter every list/read query for
 * a non-cross-campus caller — this middleware only guards the request
 * boundary, it does not filter query results itself.
 */
function scopeCampus(req, res, next) {
  if (!req.user) throw AppError.unauthorized();

  if (req.user.role.isCrossCampus) {
    req.campusScope = null;
    return next();
  }

  if (!req.user.campusId) {
    throw AppError.forbidden("Your account is not assigned to a campus.");
  }

  const bodyCampusId = req.body && typeof req.body === "object" ? req.body.campusId : undefined;
  if (bodyCampusId && bodyCampusId !== req.user.campusId) {
    throw AppError.forbidden("You cannot act on a different campus than your own.");
  }

  req.campusScope = req.user.campusId;
  next();
}

module.exports = { scopeCampus };
