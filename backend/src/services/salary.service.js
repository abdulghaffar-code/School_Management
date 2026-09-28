const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { resolveCampusFilter } = require("../utils/campusFilter");
const { writeAuditLog, getEntityAuditTrail } = require("./audit.service");
const messagingService = require("./messaging.service");

const CENTS_EPSILON = 0.01;

function sumPayments(payments) {
  return payments.reduce((sum, p) => sum + Number(p.amount), 0);
}

function serializeSalaryRecord(record) {
  const paidAmount = sumPayments(record.payments ?? []);
  return {
    id: record.id,
    teacherId: record.teacherId,
    teacherName: record.teacher?.name,
    campusId: record.campusId,
    periodYear: record.periodYear,
    periodMonth: record.periodMonth,
    amount: Number(record.amount),
    paidAmount,
    remainingAmount: Math.max(0, Number(record.amount) - paidAmount),
    status: record.status,
    payments: (record.payments ?? []).map((p) => ({ id: p.id, amount: Number(p.amount), method: p.method, paidAt: p.paidAt })),
  };
}

/** Idempotent: returns the existing record for (teacher, year, month) if
 * one already exists, otherwise creates it from the teacher's current
 * salaryAmount — a snapshot, so a later raise doesn't rewrite past payroll. */
async function ensureMonthlySalaryRecord(teacherId, periodYear, periodMonth) {
  const existing = await prisma.teacherSalaryRecord.findUnique({
    where: { teacherId_periodYear_periodMonth: { teacherId, periodYear, periodMonth } },
  });
  if (existing) return existing;

  const teacher = await prisma.teacher.findUnique({ where: { id: teacherId } });
  if (!teacher) throw AppError.notFound("Teacher not found.");

  return prisma.teacherSalaryRecord.create({
    data: {
      teacherId,
      campusId: teacher.campusId,
      periodYear,
      periodMonth,
      amount: teacher.salaryAmount,
      status: "PENDING",
    },
  });
}

/**
 * One row per active/on-leave teacher for the current payroll month —
 * the "Salary Management" overview table. Ensures every teacher has a
 * current-month record (idempotent, same as getTeacherSalaryHistory) so a
 * teacher who has never been paid still shows up as Pending rather than
 * being silently absent from the list.
 */
async function getSalaryOverview(campusScope, queryCampusId) {
  const effectiveCampusId = resolveCampusFilter(campusScope, queryCampusId);
  const now = new Date();
  const periodYear = now.getFullYear();
  const periodMonth = now.getMonth() + 1;

  const teachers = await prisma.teacher.findMany({
    where: { status: { in: ["ACTIVE", "ON_LEAVE"] }, ...(effectiveCampusId ? { campusId: effectiveCampusId } : {}) },
    include: { department: true },
    orderBy: { name: "asc" },
  });

  const records = await Promise.all(teachers.map((t) => ensureMonthlySalaryRecord(t.id, periodYear, periodMonth)));
  const recordIds = records.map((r) => r.id);
  const payments = await prisma.salaryPayment.findMany({ where: { salaryRecordId: { in: recordIds } }, orderBy: { paidAt: "desc" } });
  const paymentsByRecord = new Map();
  for (const p of payments) {
    if (!paymentsByRecord.has(p.salaryRecordId)) paymentsByRecord.set(p.salaryRecordId, []);
    paymentsByRecord.get(p.salaryRecordId).push(p);
  }

  // How much each teacher is owed in total, across every month ever
  // tracked for them — not just this one. Reads whatever
  // TeacherSalaryRecord rows already exist; doesn't generate new ones, so
  // this stays cheap even though it runs on every overview load.
  const teacherIds = teachers.map((t) => t.id);
  const allRecords = await prisma.teacherSalaryRecord.findMany({
    where: { teacherId: { in: teacherIds } },
    include: { payments: true },
  });
  const totalOwedByTeacher = new Map();
  for (const r of allRecords) {
    const remaining = Math.max(0, Number(r.amount) - sumPayments(r.payments));
    totalOwedByTeacher.set(r.teacherId, (totalOwedByTeacher.get(r.teacherId) ?? 0) + remaining);
  }

  return teachers.map((teacher, index) => {
    const record = records[index];
    const recordPayments = paymentsByRecord.get(record.id) ?? [];
    const paidAmount = sumPayments(recordPayments);
    const latestPayment = recordPayments[0]; // already sorted paidAt desc
    return {
      teacherId: teacher.id,
      teacherName: teacher.name,
      employeeId: teacher.employeeId,
      department: teacher.department.name,
      photoSeed: teacher.photoSeed,
      recordId: record.id,
      periodYear,
      periodMonth,
      amount: Number(record.amount),
      paidAmount,
      remainingAmount: Math.max(0, Number(record.amount) - paidAmount),
      totalOwed: totalOwedByTeacher.get(teacher.id) ?? 0,
      status: record.status,
      paidOn: latestPayment?.paidAt ?? null,
      method: latestPayment?.method ?? null,
    };
  });
}

async function listSalaryRecords(query, campusScope) {
  const effectiveCampusId = resolveCampusFilter(campusScope, query.campusId);
  const where = {
    ...(effectiveCampusId ? { campusId: effectiveCampusId } : {}),
    ...(query.teacherId ? { teacherId: query.teacherId } : {}),
    ...(query.status ? { status: query.status } : {}),
    // Payroll management table mirrors the overview: archived teachers'
    // records stay out of view (their history remains reachable from the
    // teacher profile's own salary-history endpoints).
    teacher: { status: { not: "ARCHIVED" } },
  };
  const [rows, total] = await Promise.all([
    prisma.teacherSalaryRecord.findMany({
      where,
      include: { teacher: true, payments: true },
      orderBy: query.sortBy ? { [query.sortBy]: query.sortDir } : [{ periodYear: "desc" }, { periodMonth: "desc" }],
      ...toPrismaPage(query),
    }),
    prisma.teacherSalaryRecord.count({ where }),
  ]);
  return { data: rows.map(serializeSalaryRecord), meta: buildMeta(query, total) };
}

/**
 * Records a disbursement against a payroll record — full or partial.
 * Omitting `amount` pays whatever remains; a smaller amount records a
 * partial payment and leaves the record (and the teacher's cached status)
 * as PARTIALLY_PAID rather than PAID. Everything — reading how much is
 * already paid, validating the new amount against what's left, and
 * writing the new payment — happens inside one transaction on `tx` so two
 * concurrent partial payments can never both "see" the same remaining
 * balance and jointly overpay.
 */
/** Best-effort receipt notification to the teacher's own portal account, if
 * they have one. Never allowed to fail the payment itself. */
async function notifySalaryPaymentReceipt(updated, payAmount, method, actorUserId, req) {
  if (!updated.teacher?.userId) return;
  const monthLabel = new Date(updated.periodYear, updated.periodMonth - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const body = `Your salary payment of PKR ${Number(payAmount).toLocaleString()} (${method.replace("_", " ")}) for ${monthLabel} has been recorded. View the receipt under My Salary.`;
  try {
    await messagingService.sendContactMessage(
      { recipientUserId: updated.teacher.userId, aboutTeacherId: updated.teacherId, channel: "IN_APP", body },
      { id: actorUserId },
      req,
    );
  } catch {
    // best-effort — see comment above
  }
}

async function paySalary(recordId, { amount, method }, actorUserId, req, campusScope) {
  // The transaction returns payAmount alongside the record — it's computed
  // (and clamped/validated) inside the callback, from `record.payments`
  // read at that point, and wasn't otherwise available afterward for the
  // audit log / notification below.
  const { record: updated, payAmount } = await prisma.$transaction(async (tx) => {
    const target = await tx.teacherSalaryRecord.findUnique({ where: { id: recordId }, select: { campusId: true } });
    if (target && campusScope && target.campusId !== campusScope) {
      throw AppError.notFound("Salary record not found.");
    }
    const record = await tx.teacherSalaryRecord.findUnique({ where: { id: recordId }, include: { payments: true, teacher: { select: { status: true } } } });
    if (!record) throw AppError.notFound("Salary record not found.");
    if (record.teacher.status === "ARCHIVED") throw AppError.conflict("This teacher is archived — restore them before recording a payment.");
    if (record.status === "PAID") throw AppError.conflict("This salary record has already been paid.");

    const paidSoFar = sumPayments(record.payments);
    const remaining = Number(record.amount) - paidSoFar;
    const resolvedPayAmount = amount ?? remaining;

    if (resolvedPayAmount <= 0) throw AppError.badRequest("Enter an amount greater than zero.");
    if (resolvedPayAmount > remaining + CENTS_EPSILON) {
      throw AppError.badRequest(`This would overpay the record — only $${remaining.toFixed(2)} remains.`);
    }

    await tx.salaryPayment.create({
      data: { salaryRecordId: recordId, amount: resolvedPayAmount, method, recordedByUserId: actorUserId },
    });

    const newPaidTotal = paidSoFar + resolvedPayAmount;
    const newStatus = newPaidTotal >= Number(record.amount) - CENTS_EPSILON ? "PAID" : "PARTIALLY_PAID";

    await tx.teacherSalaryRecord.update({ where: { id: recordId }, data: { status: newStatus } });
    await tx.teacher.update({ where: { id: record.teacherId }, data: { salaryStatus: newStatus } });

    const finalRecord = await tx.teacherSalaryRecord.findUnique({ where: { id: recordId }, include: { teacher: true, payments: true } });
    return { record: finalRecord, payAmount: resolvedPayAmount };
  });

  await writeAuditLog({
    actorUserId,
    action: "PAY_SALARY",
    entityType: "TeacherSalaryRecord",
    entityId: recordId,
    afterData: { method, amount: payAmount, status: updated.status },
    req,
  });
  await notifySalaryPaymentReceipt(updated, payAmount, method, actorUserId, req);
  return serializeSalaryRecord(updated);
}

/**
 * Pays every pending/partially-paid salary record for the current payroll
 * month in ONE transaction — the "Pay All" button. Already-paid records
 * are skipped, partial payments are topped up to full, and the whole
 * batch either succeeds or rolls back together (no half-paid month).
 * Campus scope respected; audit log + teacher notification per payment.
 */
async function payAllSalaries({ method }, actorUserId, req, campusScope) {
  const now = new Date();
  const periodYear = now.getFullYear();
  const periodMonth = now.getMonth() + 1;

  // Pre-read the eligible records outside the transaction so the summary
  // modal can show what WOULD be paid; the transaction re-checks each one,
  // so a record paid between preview and confirm stays safe.
  const candidates = await prisma.teacherSalaryRecord.findMany({
    where: {
      periodYear,
      periodMonth,
      status: { in: ["PENDING", "PARTIALLY_PAID"] },
      ...(campusScope ? { campusId: campusScope } : {}),
      // Deleted (ARCHIVED) teachers keep their PENDING monthly records
      // behind — without this filter "Pay All" would silently pay ghosts:
      // the overview only lists ACTIVE/ON_LEAVE teachers, so staff would
      // see 2 rows but pay 4 records.
      teacher: { status: { not: "ARCHIVED" } },
    },
    include: { payments: true, teacher: true },
    orderBy: { teacherId: "asc" },
  });
  const previewTotal = candidates.reduce((sum, r) => sum + Math.max(0, Number(r.amount) - sumPayments(r.payments)), 0);

  const result = await prisma.$transaction(async (tx) => {
    let paidCount = 0;
    let totalAmount = 0;
    const paid = [];
    for (const candidate of candidates) {
      // Re-read inside the transaction — status/payments may have changed.
      const record = await tx.teacherSalaryRecord.findUnique({
        where: { id: candidate.id },
        include: { payments: true, teacher: true },
      });
      if (!record || record.status === "PAID") continue;
      // Archived between the preview and this confirm — same ghost-payment
      // guard as the candidates query above.
      if (record.teacher.status === "ARCHIVED") continue;
      const remaining = Number(record.amount) - sumPayments(record.payments);
      if (remaining <= CENTS_EPSILON) continue;

      await tx.salaryPayment.create({
        data: { salaryRecordId: record.id, amount: remaining, method, recordedByUserId: actorUserId },
      });
      await tx.teacherSalaryRecord.update({ where: { id: record.id }, data: { status: "PAID" } });
      await tx.teacher.update({ where: { id: record.teacherId }, data: { salaryStatus: "PAID" } });

      paidCount += 1;
      totalAmount += remaining;
      paid.push(record);
    }
    return { paidCount, totalAmount, paid };
  });

  // Audit + notify after commit — one log entry per payment made.
  for (const record of result.paid) {
    const remaining = Number(record.amount) - sumPayments(record.payments);
    await writeAuditLog({
      actorUserId,
      action: "PAY_SALARY",
      entityType: "TeacherSalaryRecord",
      entityId: record.id,
      afterData: { method, amount: remaining, status: "PAID", bulk: true },
      req,
    });
    await notifySalaryPaymentReceipt(record, remaining, method, actorUserId, req);
  }

  return {
    periodYear,
    periodMonth,
    method,
    paidCount: result.paidCount,
    skippedCount: candidates.length - result.paidCount,
    totalAmount: result.totalAmount,
    previewCount: candidates.length,
    previewTotal,
  };
}

/**
 * One salary record, receipt-shaped — but only if it belongs to the given
 * teacherId. 404s otherwise rather than 403ing, same "don't confirm another
 * teacher's record even exists" reasoning as getMyFeeTransactionById. Backs
 * the teacher-facing receipt page (GET /teachers/me/salary-history/:recordId).
 */
async function getSalaryRecordForTeacher(recordId, teacherId) {
  const record = await prisma.teacherSalaryRecord.findUnique({
    where: { id: recordId },
    include: { teacher: true, payments: { orderBy: { paidAt: "desc" } } },
  });
  if (!record || record.teacherId !== teacherId) throw AppError.notFound("Salary record not found.");

  const latestPayment = record.payments[0];
  return {
    ...serializeSalaryRecord(record),
    periodLabel: new Date(record.periodYear, record.periodMonth - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }),
    employeeId: record.teacher.employeeId,
    paidOn: latestPayment?.paidAt ?? null,
    method: latestPayment?.method ?? null,
  };
}

/** Builds one month's row for the ledger views below — shared by both the
 * rolling 6-month history and the full since-joining history so the two
 * never drift apart in shape. */
async function buildMonthLedgerRow(teacherId, d) {
  const record = await ensureMonthlySalaryRecord(teacherId, d.getFullYear(), d.getMonth() + 1);
  const payments = await prisma.salaryPayment.findMany({
    where: { salaryRecordId: record.id },
    orderBy: { paidAt: "desc" },
    // recordedByUser powers the "Received By" column on the profile's
    // payment history — who actually recorded each disbursement.
    include: { recordedByUser: { select: { name: true } } },
  });
  const paidAmount = sumPayments(payments);
  const latestPayment = payments[0];

  return {
    id: record.id,
    month: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
    periodYear: d.getFullYear(),
    periodMonth: d.getMonth() + 1,
    amount: Number(record.amount),
    paidAmount,
    remainingAmount: Math.max(0, Number(record.amount) - paidAmount),
    status: record.status,
    paidOn: latestPayment?.paidAt,
    paidDay: latestPayment ? latestPayment.paidAt.toLocaleDateString("en-US", { weekday: "long" }) : undefined,
    paidTime: latestPayment ? latestPayment.paidAt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : undefined,
    payments: payments.map((p) => ({
      id: p.id,
      amount: Number(p.amount),
      method: p.method,
      paidAt: p.paidAt,
      // The admin/staff account that recorded this disbursement — the
      // profile's payment history names who took the money, not just
      // when and how much. Left null when the recorder was deleted.
      recordedBy: p.recordedByUser?.name ?? null,
    })),
  };
}

/**
 * Real, persisted monthly salary ledger for a teacher's profile page and
 * the Salary Management page's per-teacher history — replaces the
 * frontend's fabricated salary-history.ts. Generates any missing months
 * on the fly (idempotent) so a teacher always has a real ledger, even
 * before any disbursement has been recorded. Reports every payment
 * against a month (not just the latest), so a partially-paid month shows
 * both what's been paid and what's still owed.
 */
async function getTeacherSalaryHistory(teacherId, monthsBack = 6) {
  const now = new Date();
  const records = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    records.push(await buildMonthLedgerRow(teacherId, d));
  }
  return records;
}

/**
 * The complete ledger for "View Details" — every month from whichever is
 * later of the teacher's joining date or 5 years ago, through the current
 * month, grouped by year. The 5-year floor keeps this from generating a
 * decade-plus of empty PENDING rows for teachers with old seeded joining
 * dates on a system that's only been tracking payroll for a few months;
 * it only widens the window for teachers who joined more recently than
 * that. Unlike getSalaryOverview's totalOwed (which only reads what
 * already exists), this does generate any missing months in range —
 * it's a deliberate, one-teacher-at-a-time operation, not something that
 * runs for every row on the overview table.
 */
async function getFullTeacherSalaryHistory(teacherId) {
  const teacher = await prisma.teacher.findUnique({ where: { id: teacherId } });
  if (!teacher) throw AppError.notFound("Teacher not found.");

  const now = new Date();
  const fiveYearsAgo = new Date(now.getFullYear() - 5, now.getMonth(), 1);
  const joiningMonth = new Date(teacher.joiningDate.getFullYear(), teacher.joiningDate.getMonth(), 1);
  const start = joiningMonth > fiveYearsAgo ? joiningMonth : fiveYearsAgo;

  const months = [];
  const cursor = new Date(start);
  while (cursor <= now) {
    months.push(await buildMonthLedgerRow(teacherId, new Date(cursor)));
    cursor.setMonth(cursor.getMonth() + 1);
  }

  const byYear = new Map();
  for (const row of months) {
    if (!byYear.has(row.periodYear)) byYear.set(row.periodYear, []);
    byYear.get(row.periodYear).push(row);
  }
  return [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, monthRows]) => ({ year, months: monthRows.reverse() }));
}

/** Normalizes a salaryAmount value pulled out of an AuditLog JSON blob —
 * beforeData comes from a raw Prisma row (Decimal, JSON-serialized as a
 * string) while afterData comes from the request body (a plain number). */
function normalizeAmount(value) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * The teacher's *base rate* change history — "salary was $X, now $Y" —
 * distinct from the monthly payroll ledger above. Reuses the audit log
 * UPDATE_TEACHER entries already written by teacher.service.js's
 * updateTeacher (which snapshots the full pre-update row as beforeData),
 * filtered down to only the entries where salaryAmount actually changed —
 * an edit to the teacher's name or department alone produces no row here.
 */
async function getTeacherSalaryAmountHistory(teacherId) {
  const logs = await getEntityAuditTrail("Teacher", teacherId, ["UPDATE_TEACHER"]);
  return logs
    .map((log) => ({
      changedAt: log.createdAt,
      oldAmount: normalizeAmount(log.beforeData?.salaryAmount),
      newAmount: normalizeAmount(log.afterData?.salaryAmount),
    }))
    .filter((row) => row.oldAmount !== null && row.newAmount !== null && row.oldAmount !== row.newAmount);
}

module.exports = {
  ensureMonthlySalaryRecord,
  getSalaryOverview,
  getTeacherSalaryHistory,
  getFullTeacherSalaryHistory,
  getTeacherSalaryAmountHistory,
  listSalaryRecords,
  paySalary,
  payAllSalaries,
  getSalaryRecordForTeacher,
  serializeSalaryRecord,
};
