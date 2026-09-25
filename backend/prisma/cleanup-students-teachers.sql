-- One-time cleanup: delete ALL student and teacher data (and every record
-- that hangs off them) while preserving the school's structure:
--   KEPT: campuses, grades/classes (ClassSection), subjects, departments,
--         grade fee structure (GradeFeeHead), holidays, SchoolSettings,
--         RBAC scaffolding (Role/RolePermission/PermissionModule),
--         EnrollmentSequenceCounter (so new display IDs don't restart at 1
--         and collide with anything already printed).
--   DELETED: students, guardians, teachers, their User logins, attendance,
--         fees/transactions, salaries, timetable slots, files, logs.
--   KEPT USERS: only the super-admin login(s) whose role shortCode is
--         'super_admin' — every other User row is deleted.
--
-- Run in Neon → SQL Editor, whole script at once. Wrapped in a
-- transaction: if anything errors, nothing is deleted.

BEGIN;

-- 1. Break FK references that point at Teacher/Student non-cascading ------
UPDATE "Campus"     SET "principalId"   = NULL;  -- principal is a Teacher
UPDATE "Department" SET "headTeacherId" = NULL;  -- HOD is a Teacher
UPDATE "ClassSection" SET "teacherId"   = NULL;  -- homeroom teacher

-- 2. Leaf tables (no FKs pointing at them) -------------------------------
DELETE FROM "ActivityLogEntry";
DELETE FROM "AuditLog";
DELETE FROM "ContactMessage";
DELETE FROM "BroadcastRecipientDelivery";
DELETE FROM "TimetableSlot";
DELETE FROM "StudentAttendance";
DELETE FROM "TeacherAttendance";
DELETE FROM "SalaryPayment";
DELETE FROM "FeeInvoicePayment";
DELETE FROM "FeeTransactionItem";
DELETE FROM "FeeInvoiceItem";
DELETE FROM "StudentFeeOverrideHead";
DELETE FROM "TeacherSubject";
DELETE FROM "RefreshToken";
DELETE FROM "PasswordResetOtp";
DELETE FROM "LoginInviteToken";

-- 3. Tables that depended on step-2 rows ---------------------------------
DELETE FROM "BroadcastMessage";
DELETE FROM "FeeTransaction";
DELETE FROM "FeeInvoice";
DELETE FROM "TeacherSalaryRecord";
DELETE FROM "File";

-- 4. People (children before parents) ------------------------------------
DELETE FROM "Student";
DELETE FROM "Guardian";
DELETE FROM "Teacher";

-- 5. Users: keep ONLY super_admin logins ---------------------------------
DELETE FROM "User"
WHERE "id" IN (
  SELECT u."id" FROM "User" u
  JOIN "Role" r ON r."id" = u."roleId"
  WHERE r."shortCode" <> 'super_admin'
);

COMMIT;

-- Sanity check after commit — expected: users = count of super_admin
-- logins (usually 1), students/teachers = 0, structure counts untouched.
SELECT
  (SELECT count(*) FROM "User")    AS users,
  (SELECT count(*) FROM "Student") AS students,
  (SELECT count(*) FROM "Teacher") AS teachers,
  (SELECT count(*) FROM "Campus")  AS campuses,
  (SELECT count(*) FROM "Grade")   AS grades,
  (SELECT count(*) FROM "ClassSection") AS class_sections,
  (SELECT count(*) FROM "Subject") AS subjects;
