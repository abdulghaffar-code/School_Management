-- ClassSection.displayOrder: manual, campus-wide ordering set from the
-- Classes page drag-and-drop and honoured by every class list/picker.
-- Backfill: mirror the old implicit order (grade displayOrder, then
-- section name) by numbering each campus's sections in that sequence, so
-- nothing visually jumps when the column first goes live.
-- Idempotent (IF NOT EXISTS everywhere, backfill re-runs cleanly) so a
-- partially-applied attempt can simply be replayed.
ALTER TABLE "ClassSection" ADD COLUMN IF NOT EXISTS "displayOrder" INTEGER NOT NULL DEFAULT 0;

WITH ranked AS (
  SELECT
    cs."id" AS section_id,
    ROW_NUMBER() OVER (
      PARTITION BY cs."campusId"
      ORDER BY g."displayOrder" ASC, cs."section" ASC
    ) - 1 AS rn
  FROM "ClassSection" cs
  JOIN "Grade" g ON g."id" = cs."gradeId"
)
UPDATE "ClassSection" cs
SET "displayOrder" = ranked.rn
FROM ranked
WHERE ranked.section_id = cs."id";

CREATE INDEX IF NOT EXISTS "ClassSection_campusId_displayOrder_idx" ON "ClassSection"("campusId", "displayOrder");
