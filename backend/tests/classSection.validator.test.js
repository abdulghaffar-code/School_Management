const test = require("node:test");
const assert = require("node:assert/strict");
const { createClassSectionSchema } = require("../src/validators/classSection.validator");

// ---------------------------------------------------------------------------
// Regression tests for the Add-Class "Validation failed. gradeId: Invalid
// input: expected string, received undefined" bug. The Add-Class modal sends
// either an existing gradeId OR a newGrade payload (inline grade creation,
// one HTTP round trip) — never both. gradeId must therefore be optional,
// and the payload must validate cleanly when only newGrade is present.
// ---------------------------------------------------------------------------

const CAMPUS = "campus-1";

test("accepts newGrade without gradeId (Add-Class inline grade creation)", () => {
  const result = createClassSectionSchema.safeParse({
    campusId: CAMPUS,
    section: "a",
    newGrade: { name: "Class 6", shortCode: "C6", displayOrder: 6 },
  });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.section, "A"); // section is uppercased
    assert.equal(result.data.newGrade.name, "Class 6");
    assert.equal(result.data.gradeId, undefined);
  }
});

test("accepts an existing gradeId without newGrade", () => {
  const result = createClassSectionSchema.safeParse({
    gradeId: "grade-1",
    campusId: CAMPUS,
    section: "B",
  });
  assert.equal(result.success, true);
});

test("rejects gradeId and newGrade together", () => {
  const result = createClassSectionSchema.safeParse({
    gradeId: "grade-1",
    campusId: CAMPUS,
    section: "A",
    newGrade: { name: "Class 6", shortCode: "C6" },
  });
  assert.equal(result.success, false);
});

test("rejects payload with neither gradeId nor newGrade", () => {
  const result = createClassSectionSchema.safeParse({
    campusId: CAMPUS,
    section: "A",
  });
  assert.equal(result.success, false);
  if (!result.success) {
    const gradeIdIssues = result.error.issues.filter((i) => i.path[0] === "gradeId");
    assert.ok(gradeIdIssues.length > 0, "expected a gradeId-specific issue");
  }
});

test("rejects an empty newGrade.name", () => {
  const result = createClassSectionSchema.safeParse({
    campusId: CAMPUS,
    section: "A",
    newGrade: { name: "   ", shortCode: "C6" },
  });
  assert.equal(result.success, false);
});
