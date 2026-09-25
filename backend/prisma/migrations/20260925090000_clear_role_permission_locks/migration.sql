-- Unlock every RolePermission row. Older seed versions stamped some rows
-- locked (e.g. "settings" for teacher/accountant/student/parent roles),
-- which made them permanently non-editable on the roles page (the UI hides
-- the toggle AND the backend rejects changes with 403). Locks are no longer
-- part of the permission model: Super Admin is protected by its
-- isCrossCampus check instead, so these flags can be cleared wholesale.
UPDATE "RolePermission" SET "locked" = false WHERE "locked" = true;
