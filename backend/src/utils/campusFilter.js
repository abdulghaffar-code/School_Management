/**
 * Resolves the campus a query should filter to. `campusScope` (from
 * `middleware/scopeCampus.js`) is the caller's own campus for a
 * non-cross-campus role and is always authoritative — a query-string
 * `campusId` can never override it. Without this, a campus-scoped role
 * could see another campus's data just by hand-editing `?campusId=` on the
 * request, since only `req.body.campusId` was ever checked for a mismatch,
 * never `req.query.campusId`.
 *
 * For a cross-campus role, `campusScope` is always null, so their own
 * chosen `queryCampusId` (e.g. their active-campus selection in the
 * Topbar switcher) is honored as-is; absent, it means "every campus,"
 * matching this app's original unfiltered behavior for those roles.
 */
const { AppError } = require("../utils/appError");

function resolveCampusFilter(campusScope, queryCampusId) {
  return campusScope || queryCampusId || undefined;
}

/**
 * Single-row campus authorization for fetch/update-by-id endpoints — the
 * counterpart to resolveCampusFilter for list endpoints. A campus-scoped
 * caller (campusScope set) may only ever touch rows that belong to their
 * own campus; anything else is answered with 404 rather than 403 so a
 * guessed/forged id can't be used to even confirm another campus's record
 * exists (same don't-leak-existence reasoning as getMyFeeTransactionById).
 * Cross-campus callers (campusScope null) pass unrestricted.
 *
 * Every service function that loads a single row by an id taken from the
 * request must call this right after loading it — without it, a
 * campus-scoped admin can read or mutate another campus's student,
 * teacher, fee transaction, salary record, or attendance row just by
 * editing the id in the URL, even though every LIST endpoint is already
 * properly scoped.
 */
function assertInCampusScope(record, campusScope, label = "Record") {
  if (campusScope && record && record.campusId !== campusScope) {
    throw AppError.notFound(`${label} not found.`);
  }
}

module.exports = { resolveCampusFilter, assertInCampusScope };
