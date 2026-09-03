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
function resolveCampusFilter(campusScope, queryCampusId) {
  return campusScope || queryCampusId || undefined;
}

module.exports = { resolveCampusFilter };
