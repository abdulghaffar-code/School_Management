-- Trash (soft delete) for Grade: set when the class's last active section
-- is deleted/archived (automatic) or an admin deletes the class from
-- Subjects & Fee. Trashed grades vanish from every picker/list site-wide
-- but stay restorable from Settings → Trash until permanently deleted.
ALTER TABLE "Grade" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Grade_campusId_deletedAt_idx" ON "Grade"("campusId", "deletedAt");
