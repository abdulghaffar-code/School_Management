-- One-time production data wipe — run in Neon's SQL Editor.
-- Deletes every business/transactional record (campuses, students,
-- teachers, fees, attendance, messages, files, logs, etc.) while
-- preserving the RBAC scaffolding (Role/RolePermission/PermissionModule),
-- SchoolSettings, and the admin@ewe.edu super-admin login.
--
-- This is the SQL equivalent of prisma/cleanup-data.js — same order,
-- same scope. Wrapped in a transaction: if anything errors, nothing is
-- deleted. Change the email below first if you want to keep a different
-- account.

BEGIN;

-- 1. Break FK cycles by nulling the referencing columns first
UPDATE "User" SET "campusId" = NULL WHERE "email" = 'admin@ewe.edu';
UPDATE "Campus" SET "principalId" = NULL;
UPDATE "Department" SET "headTeacherId" = NULL;
UPDATE "Role" SET "departmentId" = NULL;

-- 2. Leaf / log / join tables (nothing references these)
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
DELETE FROM "GradeFeeHead";
DELETE FROM "GradeSubject";
DELETE FROM "RefreshToken";
DELETE FROM "PasswordResetOtp";
DELETE FROM "LoginInviteToken";
DELETE FROM "Expense";

-- 3. Tables that depended only on step-2 rows
DELETE FROM "BroadcastMessage";
DELETE FROM "FeeTransaction";
DELETE FROM "FeeInvoice";
DELETE FROM "TeacherSalaryRecord";
DELETE FROM "File";
DELETE FROM "PeriodScheduleVersion"; -- cascades PeriodSlotDef (ON DELETE CASCADE)
DELETE FROM "Holiday";

-- 4. People / academic-structure tables, in dependency order
DELETE FROM "Student";
DELETE FROM "Guardian";
DELETE FROM "ClassSection";
DELETE FROM "Teacher";
DELETE FROM "EnrollmentSequenceCounter";
DELETE FROM "Campus";
DELETE FROM "Grade";
DELETE FROM "Subject";
DELETE FROM "Department";

-- 5. Every other User (guardians/students/teachers/staff accounts)
DELETE FROM "User" WHERE "email" <> 'admin@ewe.edu';

COMMIT;

-- Sanity check — should show 1 row (the kept admin) and 0 everywhere else.
SELECT
  (SELECT count(*) FROM "User") AS users,
  (SELECT count(*) FROM "Student") AS students,
  (SELECT count(*) FROM "Teacher") AS teachers,
  (SELECT count(*) FROM "Campus") AS campuses;
