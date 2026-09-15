-- Campus-scope the Grade table: each campus owns its own class list,
-- subjects, and fee structures (user request: "har campus ki apni classes
-- hongi, har cheez apni hogi, initial se add karni hogi"). Grade rows that
-- were previously shared school-wide are DUPLICATED per campus — every
-- ClassSection keeps pointing at its own campus's copy, so students, fees,
-- and timetables stay valid and each campus can now edit its copy
-- independently (which is the entire point).
--
-- FeeHeads and GradeSubjects cascade from their Grade row, so the copies
-- start life with exactly the fee/subject configuration the campus's
-- classes were actually using at migration time. Nothing else references
-- Grade directly except ClassSection (verified: GradeSubject, GradeFeeHead,
-- ClassSection are the only three relations in schema.prisma).

-- 1) Drop the school-wide unique constraints before adding the campus link.
DROP INDEX IF EXISTS "Grade_name_key";
DROP INDEX IF EXISTS "Grade_shortCode_key";

-- 2) Nullable first, so the backfill below can run before the NOT NULL is
--    imposed.
ALTER TABLE "Grade" ADD COLUMN "campusId" TEXT;

-- 3) Backfill: for every (grade, campus) pair actually reachable from an
--    existing ClassSection, clone the grade row (plus its fee heads and
--    subject links) onto that campus, then repoint that campus's class
--    sections at the clone. Idempotent: DISTINCT stops double-inserting
--    when a campus already has several sections of the same grade; the
--    WHERE NOT EXISTS guard makes re-running safe.
WITH pairs AS (
  SELECT DISTINCT cs."campusId", cs."gradeId"
  FROM "ClassSection" cs
),
cloned AS (
  INSERT INTO "Grade" ("id", "campusId", "name", "shortCode", "displayOrder", "createdAt", "updatedAt")
  SELECT
    gen_random_uuid()::text,
    p."campusId",
    g."name",
    g."shortCode",
    g."displayOrder",
    now(),
    now()
  FROM pairs p
  JOIN "Grade" g ON g."id" = p."gradeId"
  WHERE NOT EXISTS (
    SELECT 1 FROM "Grade" g2
    WHERE g2."campusId" = p."campusId" AND g2."name" = (SELECT g3."name" FROM "Grade" g3 WHERE g3."id" = p."gradeId")
  )
  RETURNING "id", "campusId", "name"
)
-- Repoint class sections onto their campus's own copy of the grade.
UPDATE "ClassSection" cs
SET "gradeId" = cloned."id"
FROM cloned
WHERE cs."campusId" = cloned."campusId" AND cs."gradeId" IN (
  SELECT g."id" FROM "Grade" g WHERE g."campusId" IS NULL AND g."name" = cloned."name"
);

-- 4) Also copy fee heads + subject links onto each clone. Done after the
--    repoint because the clones' ids are generated inside the CTE; a second
--    pass matches clones to originals by (campusId, name).
INSERT INTO "GradeFeeHead" ("id", "gradeId", "label", "amount", "sortOrder")
SELECT gen_random_uuid()::text, clone."id", h."label", h."amount", h."sortOrder"
FROM "Grade" clone
JOIN "Grade" orig ON orig."campusId" IS NULL AND orig."name" = clone."name"
JOIN "GradeFeeHead" h ON h."gradeId" = orig."id"
WHERE clone."campusId" IS NOT NULL;

INSERT INTO "GradeSubject" ("id", "gradeId", "subjectId", "sortOrder")
SELECT gen_random_uuid()::text, clone."id", gs."subjectId", gs."sortOrder"
FROM "Grade" clone
JOIN "Grade" orig ON orig."campusId" IS NULL AND orig."name" = clone."name"
JOIN "GradeSubject" gs ON gs."gradeId" = orig."id"
WHERE clone."campusId" IS NOT NULL;

-- 5) Clean up: any original grade row that no longer has class sections
--    pointing at it was fully cloned everywhere it was used — delete it so
--    its (campusId = NULL) state never becomes visible through the API.
DELETE FROM "Grade" g
WHERE g."campusId" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "ClassSection" cs WHERE cs."gradeId" = g."id");

-- 6) Anything still orphaned (a grade with no class sections anywhere, so
--    it was never cloned and is unreachable from the UI anyway) is deleted
--    too — the new NOT NULL + FK cannot hold otherwise. GradeFeeHead /
--    GradeSubject rows go with them via their ON DELETE CASCADE.
DELETE FROM "Grade" g
WHERE g."campusId" IS NULL;

-- 7) Enforce the new invariants.
ALTER TABLE "Grade" ALTER COLUMN "campusId" SET NOT NULL;
ALTER TABLE "Grade"
  ADD CONSTRAINT "Grade_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "Campus"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Grade_campusId_idx" ON "Grade"("campusId");
CREATE UNIQUE INDEX "Grade_campusId_name_key" ON "Grade"("campusId", "name");
CREATE UNIQUE INDEX "Grade_campusId_shortCode_key" ON "Grade"("campusId", "shortCode");
