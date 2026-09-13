const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveCampusFilter, assertInCampusScope } = require("../src/utils/campusFilter");

// ---------------------------------------------------------------------------
// resolveCampusFilter — the list-endpoint campus precedence rule
// ---------------------------------------------------------------------------

test("campusScope always wins over a client-supplied query campusId", () => {
  assert.equal(resolveCampusFilter("campus-a", "campus-b"), "campus-a");
});

test("a campus-scoped caller's query campusId can never widen the result", () => {
  // Previously listUsers spread campusScope and then query.campusId over
  // it, letting ?campusId= leak every other campus's users.
  assert.equal(resolveCampusFilter("campus-a", "campus-a"), "campus-a");
  assert.notEqual(resolveCampusFilter("campus-a", "campus-b"), "campus-b");
});

test("cross-campus callers (null scope) get their chosen query filter", () => {
  assert.equal(resolveCampusFilter(null, "campus-b"), "campus-b");
});

test("no scope and no query filter means 'every campus' (undefined)", () => {
  assert.equal(resolveCampusFilter(null, undefined), undefined);
  assert.equal(resolveCampusFilter(null, ""), undefined);
});

// ---------------------------------------------------------------------------
// assertInCampusScope — the by-id endpoint campus rule (404, never 403)
// ---------------------------------------------------------------------------

test("out-of-scope record is rejected with 404 (not 403)", () => {
  const record = { campusId: "campus-b" };
  assert.throws(() => assertInCampusScope(record, "campus-a", "Student"), (err) => {
    assert.equal(err.statusCode, 404);
    return true;
  });
});

test("in-scope record passes", () => {
  assert.doesNotThrow(() => assertInCampusScope({ campusId: "campus-a" }, "campus-a", "Student"));
});

test("cross-campus caller (null scope) passes any record", () => {
  assert.doesNotThrow(() => assertInCampusScope({ campusId: "campus-z" }, null, "Student"));
});

test("missing record passes through (caller handles 404 itself)", () => {
  assert.doesNotThrow(() => assertInCampusScope(null, "campus-a", "Student"));
});

test("record without a campusId is rejected for a scoped caller", () => {
  assert.throws(() => assertInCampusScope({}, "campus-a", "Student"), (err) => err.statusCode === 404);
});
