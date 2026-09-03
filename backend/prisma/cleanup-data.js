require("dotenv").config();

/**
 * One-time production data wipe — deletes every business/transactional
 * record (campuses, students, teachers, fees, attendance, messages, files,
 * logs, etc.) while preserving:
 *   - The RBAC scaffolding (PermissionModule, Role, RolePermission) so the
 *     app keeps functioning.
 *   - SchoolSettings (singleton working-days config).
 *   - Exactly one User row: the super-admin identified by KEEP_USER_EMAIL
 *     below, so its login keeps working.
 *
 * Deletion order respects every FK in schema.prisma — children before
 * parents, with the few FK cycles (Campus.principalId / Teacher.campusId,
 * Department.headTeacherId / Teacher.departmentId, Role.departmentId /
 * Department) broken by nulling the referencing column first.
 *
 * Safe to re-run: every step is a deleteMany/updateMany, which is a no-op
 * once its target rows are already gone.
 *
 * Run once via `node prisma/cleanup-data.js` (see the Render start-command
 * trick used for prisma/seed.js — same idea, remove afterward).
 */

const { prisma } = require("../src/config/prisma");

const KEEP_USER_EMAIL = "admin@ewe.edu";

async function main() {
  const keepUser = await prisma.user.findUnique({ where: { email: KEEP_USER_EMAIL } });
  if (!keepUser) {
    throw new Error(`Refusing to proceed: no user found with email ${KEEP_USER_EMAIL}`);
  }
  console.log(`Keeping user: ${keepUser.email} (${keepUser.id})`);

  // ---- 1. Break FK cycles by nulling the referencing columns first ----
  await prisma.user.update({ where: { id: keepUser.id }, data: { campusId: null } });
  await prisma.campus.updateMany({ data: { principalId: null } });
  await prisma.department.updateMany({ data: { headTeacherId: null } });
  await prisma.role.updateMany({ data: { departmentId: null } });

  // ---- 2. Leaf / log / join tables (nothing references these) ----
  const leafDeletes = [
    ["ActivityLogEntry", () => prisma.activityLogEntry.deleteMany()],
    ["AuditLog", () => prisma.auditLog.deleteMany()],
    ["ContactMessage", () => prisma.contactMessage.deleteMany()],
    ["BroadcastRecipientDelivery", () => prisma.broadcastRecipientDelivery.deleteMany()],
    ["TimetableSlot", () => prisma.timetableSlot.deleteMany()],
    ["StudentAttendance", () => prisma.studentAttendance.deleteMany()],
    ["TeacherAttendance", () => prisma.teacherAttendance.deleteMany()],
    ["SalaryPayment", () => prisma.salaryPayment.deleteMany()],
    ["FeeInvoicePayment", () => prisma.feeInvoicePayment.deleteMany()],
    ["FeeTransactionItem", () => prisma.feeTransactionItem.deleteMany()],
    ["FeeInvoiceItem", () => prisma.feeInvoiceItem.deleteMany()],
    ["StudentFeeOverrideHead", () => prisma.studentFeeOverrideHead.deleteMany()],
    ["TeacherSubject", () => prisma.teacherSubject.deleteMany()],
    ["GradeFeeHead", () => prisma.gradeFeeHead.deleteMany()],
    ["GradeSubject", () => prisma.gradeSubject.deleteMany()],
    ["RefreshToken", () => prisma.refreshToken.deleteMany()],
    ["PasswordResetOtp", () => prisma.passwordResetOtp.deleteMany()],
    ["LoginInviteToken", () => prisma.loginInviteToken.deleteMany()],
    ["Expense", () => prisma.expense.deleteMany()],
  ];
  for (const [name, fn] of leafDeletes) {
    const { count } = await fn();
    console.log(`  deleted ${count} ${name}`);
  }

  // ---- 3. Tables that depended only on step-2 rows ----
  const midDeletes = [
    ["BroadcastMessage", () => prisma.broadcastMessage.deleteMany()],
    ["FeeTransaction", () => prisma.feeTransaction.deleteMany()],
    ["FeeInvoice", () => prisma.feeInvoice.deleteMany()],
    ["TeacherSalaryRecord", () => prisma.teacherSalaryRecord.deleteMany()],
    ["File", () => prisma.file.deleteMany()],
    ["PeriodScheduleVersion", () => prisma.periodScheduleVersion.deleteMany()], // cascades PeriodSlotDef
    ["Holiday", () => prisma.holiday.deleteMany()],
  ];
  for (const [name, fn] of midDeletes) {
    const { count } = await fn();
    console.log(`  deleted ${count} ${name}`);
  }

  // ---- 4. People / academic-structure tables, in dependency order ----
  const structDeletes = [
    ["Student", () => prisma.student.deleteMany()],
    ["Guardian", () => prisma.guardian.deleteMany()],
    ["ClassSection", () => prisma.classSection.deleteMany()],
    ["Teacher", () => prisma.teacher.deleteMany()],
    ["EnrollmentSequenceCounter", () => prisma.enrollmentSequenceCounter.deleteMany()],
    ["Campus", () => prisma.campus.deleteMany()],
    ["Grade", () => prisma.grade.deleteMany()],
    ["Subject", () => prisma.subject.deleteMany()],
    ["Department", () => prisma.department.deleteMany()],
  ];
  for (const [name, fn] of structDeletes) {
    const { count } = await fn();
    console.log(`  deleted ${count} ${name}`);
  }

  // ---- 5. Every other User (guardians/students/teachers/staff accounts) ----
  const { count: usersDeleted } = await prisma.user.deleteMany({
    where: { id: { not: keepUser.id } },
  });
  console.log(`  deleted ${usersDeleted} User (kept ${keepUser.email})`);

  console.log("Cleanup complete.");
}

main()
  .catch((err) => {
    console.error("Cleanup failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
