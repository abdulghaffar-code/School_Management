-- Fee collection becomes accountant-only: a teacher keeps read access to
-- student invoices and fee status but can no longer record payments (the
-- fee.collectPayment sub-feature mirrors fee:create, so clearing create
-- removes the Collect Fee path end to end). Students and parents were
-- already view-only and are untouched.
UPDATE "RolePermission" AS rp
SET "create" = false, "edit" = false
FROM "Role" AS r
WHERE rp."roleId" = r."id"
  AND r."shortCode" = 'teacher'
  AND rp."moduleKey" = 'fee';

UPDATE "RolePermission" AS rp
SET "create" = false
FROM "Role" AS r
WHERE rp."roleId" = r."id"
  AND r."shortCode" = 'teacher'
  AND rp."moduleKey" = 'fee.collectPayment';

-- Bust the in-memory permission cache on every running instance: the cache
-- is keyed by `${roleId}:${permissionsVersion}`, so bumping the version
-- makes cached "teacher can create fee" entries unreachable immediately.
UPDATE "Role" SET "permissionsVersion" = "permissionsVersion" + 1 WHERE "shortCode" = 'teacher';
