const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { resolveCampusFilter, assertInCampusScope } = require("../utils/campusFilter");
const { writeAuditLog } = require("./audit.service");
const { logActivity } = require("./activity.service");
const { getMyOrChildStudentIds } = require("./student.service");
const messagingService = require("./messaging.service");

// ---------------------------------------------------------------------------
// Effective fee + invoice generation
// ---------------------------------------------------------------------------

/** Same precedence as student.service.js::getEffectiveFee, duplicated here
 * (rather than imported) to avoid a circular require between the two
 * services; both read the same underlying tables. */
async function resolveEffectiveFeeHeads(studentId) {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: { customFeeHeads: true, classSection: { include: { grade: { include: { feeHeads: true } } } } },
  });
  if (!student) throw AppError.notFound("Student not found.");

  const source = student.customFeeHeads.length > 0 ? student.customFeeHeads : student.classSection.grade.feeHeads;
  return { student, feeHeads: source.map((h) => ({ label: h.label, amount: Number(h.amount) })) };
}

/**
 * Idempotent: returns the existing invoice for (student, year, month) if
 * one was already generated, otherwise snapshots the student's current
 * effective fee heads into a new invoice. Later edits to a grade's fee
 * structure never retroactively change an already-generated invoice.
 */
async function ensureMonthlyInvoice(studentId, periodYear, periodMonth) {
  const existing = await prisma.feeInvoice.findUnique({
    where: { studentId_periodYear_periodMonth: { studentId, periodYear, periodMonth } },
    include: { items: true },
  });
  if (existing) return existing;

  const { student, feeHeads } = await resolveEffectiveFeeHeads(studentId);
  const totalAmount = feeHeads.reduce((sum, h) => sum + h.amount, 0);
  const dueDate = new Date(periodYear, periodMonth - 1, 10);

  return prisma.feeInvoice.create({
    data: {
      studentId,
      classSectionId: student.classSectionId,
      campusId: student.campusId,
      periodYear,
      periodMonth,
      dueDate,
      totalAmount,
      status: "PENDING",
      items: { create: feeHeads.map((h) => ({ label: h.label, amount: h.amount })) },
    },
    include: { items: true },
  });
}

/** Sum of payments applied via still-SUCCESS transactions. A reversed
 * transaction's payments stop counting automatically, since this filters
 * on the linked transaction's live status rather than storing a
 * separately-maintained running balance.
 *
 * Takes an optional Prisma client so a caller running inside an
 * interactive transaction can pass `tx` — using the bare `prisma` client
 * there would query a separate connection that can't see this
 * transaction's own uncommitted writes yet (e.g. a payment row created
 * moments earlier in the same transaction), undercounting what's been
 * paid and misclassifying a fully-paid invoice as still outstanding. */
async function getInvoicePaidAmount(invoiceId, client = prisma) {
  const payments = await client.feeInvoicePayment.findMany({
    where: { invoiceId, transaction: { status: "SUCCESS" } },
    select: { amountApplied: true },
  });
  return payments.reduce((sum, p) => sum + Number(p.amountApplied), 0);
}

async function recomputeInvoiceStatus(tx, invoiceId) {
  const invoice = await tx.feeInvoice.findUnique({ where: { id: invoiceId } });
  const paid = await getInvoicePaidAmount(invoiceId, tx);
  const outstanding = Number(invoice.totalAmount) - paid;

  let status;
  if (outstanding <= 0) status = "PAID";
  else if (invoice.dueDate < new Date()) status = "OVERDUE";
  else status = "PENDING";

  await tx.feeInvoice.update({ where: { id: invoiceId }, data: { status } });
  return status;
}

/** Mirrors the current month's invoice status onto Student.feeStatus, the
 * justified read-hot cache used by every student list row. */
async function syncStudentFeeStatusCache(tx, studentId) {
  const now = new Date();
  const currentInvoice = await tx.feeInvoice.findUnique({
    where: { studentId_periodYear_periodMonth: { studentId, periodYear: now.getFullYear(), periodMonth: now.getMonth() + 1 } },
  });
  if (currentInvoice) {
    await tx.student.update({ where: { id: studentId }, data: { feeStatus: currentInvoice.status } });
  }
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

function serializeTransaction(txn) {
  return {
    id: txn.id,
    displayId: txn.displayId,
    studentId: txn.studentId,
    studentName: txn.student?.name,
    amount: Number(txn.amount),
    date: txn.paidAt,
    method: txn.method,
    status: txn.status,
    items: txn.items.map((i) => ({ label: i.label, amount: Number(i.amount) })),
    reversalOfTransactionId: txn.reversalOfTransactionId,
  };
}

function generateTransactionDisplayId() {
  return `TXN-${Date.now().toString(36).toUpperCase()}`;
}

/**
 * Records a real payment against the student's actual open invoices, in
 * oldest-first order. The client only ever supplies the amount actually
 * collected (a legitimate input — "how much cash did the admin receive") —
 * it never supplies what is owed or which invoice line items to credit;
 * both are always resolved server-side from persisted FeeInvoice rows.
 */
/** Best-effort receipt notification to whichever portal accounts exist for
 * this family — the student's own account (if they have one) AND the
 * guardian's (if they have one); either, both, or neither may exist, and
 * each is attempted independently. Never allowed to fail the payment
 * itself — a payment that already committed must not roll back or error
 * out just because a notification couldn't be delivered. */
async function notifyFeePaymentReceipt(transaction, student, actorUserId, req) {
  const recipientUserIds = [];
  if (student.userId) recipientUserIds.push(student.userId);
  const guardian = await prisma.guardian.findUnique({ where: { id: student.guardianId } });
  if (guardian?.userId) recipientUserIds.push(guardian.userId);

  const body = `A fee payment of PKR ${Number(transaction.amount).toLocaleString()} (${transaction.method.replace("_", " ")}) was recorded for ${student.name}. View the receipt under My Fees.`;
  for (const recipientUserId of recipientUserIds) {
    try {
      await messagingService.sendContactMessage(
        { recipientUserId, aboutStudentId: student.id, channel: "IN_APP", body },
        { id: actorUserId },
        req,
      );
    } catch {
      // best-effort — see comment above
    }
  }
}

async function recordPayment(input, actorUserId, req, campusScope) {
  const student = await prisma.student.findUnique({ where: { id: input.studentId } });
  if (!student) throw AppError.notFound("Student not found.");
  // A campus-scoped clerk must not be able to record payments against
  // another campus's student (which would put real money transactions
  // onto the wrong campus's books).
  assertInCampusScope(student, campusScope, "Student");

  const now = new Date();
  await ensureMonthlyInvoice(student.id, now.getFullYear(), now.getMonth() + 1);

  const openInvoices = await prisma.feeInvoice.findMany({
    where: { studentId: student.id, status: { in: ["PENDING", "OVERDUE"] } },
    orderBy: [{ periodYear: "asc" }, { periodMonth: "asc" }],
  });

  const transaction = await prisma.$transaction(async (tx) => {
    const created = await tx.feeTransaction.create({
      data: {
        displayId: generateTransactionDisplayId(),
        studentId: student.id,
        campusId: student.campusId,
        amount: input.amount,
        method: input.method,
        status: "SUCCESS",
        recordedByUserId: actorUserId,
      },
    });

    let remaining = input.amount;
    const items = [];
    for (const invoice of openInvoices) {
      if (remaining <= 0) break;
      const paidSoFar = await getInvoicePaidAmount(invoice.id, tx);
      const outstanding = Number(invoice.totalAmount) - paidSoFar;
      if (outstanding <= 0) continue;

      const applied = Math.min(outstanding, remaining);
      await tx.feeInvoicePayment.create({
        data: { transactionId: created.id, invoiceId: invoice.id, amountApplied: applied },
      });
      items.push({ label: `${invoice.periodMonth}/${invoice.periodYear} Fee`, amount: applied });
      remaining -= applied;
      await recomputeInvoiceStatus(tx, invoice.id);
    }

    // Any amount beyond what's currently owed is recorded as a credit line
    // on the transaction itself (visible on the receipt) rather than
    // silently discarded or rejected — a common real-world "paid ahead" case.
    if (remaining > 0) {
      items.push({ label: "Advance Payment / Credit", amount: remaining });
    }

    for (const item of items) {
      await tx.feeTransactionItem.create({ data: { transactionId: created.id, label: item.label, amount: item.amount } });
    }

    await syncStudentFeeStatusCache(tx, student.id);

    return tx.feeTransaction.findUnique({ where: { id: created.id }, include: { items: true, student: true } });
  });

  await writeAuditLog({
    actorUserId,
    action: "RECORD_PAYMENT",
    entityType: "FeeTransaction",
    entityId: transaction.id,
    afterData: { studentId: student.id, amount: input.amount, method: input.method },
    req,
  });
  await logActivity({
    title: "Fee Payment Received",
    detail: `${student.name} paid $${Number(input.amount).toLocaleString()} via ${input.method.replace("_", " ")}.`,
    icon: "wallet",
    actorUserId,
    campusId: student.campusId,
    relatedStudentId: student.id,
    relatedTransactionId: transaction.id,
  });
  await notifyFeePaymentReceipt(transaction, student, actorUserId, req);

  return serializeTransaction(transaction);
}

/**
 * Never deletes a transaction (PROJECT_RULES.md §11). Instead: the
 * original's status flips to REVERSED (which automatically excludes its
 * FeeInvoicePayment rows from every outstanding-balance calculation, since
 * those filter on `transaction.status === "SUCCESS"`), affected invoices'
 * statuses are recomputed, and a linked reversal record is created purely
 * for audit/receipt visibility.
 */
async function reverseTransaction(transactionId, actorUserId, req, campusScope) {
  const original = await prisma.feeTransaction.findUnique({
    where: { id: transactionId },
    include: { invoiceApplications: true, items: true },
  });
  if (!original) throw AppError.notFound("Transaction not found.");
  assertInCampusScope(original, campusScope, "Transaction");
  if (original.status !== "SUCCESS") throw AppError.conflict("Only a successful transaction can be reversed.");

  const reversal = await prisma.$transaction(async (tx) => {
    await tx.feeTransaction.update({ where: { id: original.id }, data: { status: "REVERSED" } });

    const created = await tx.feeTransaction.create({
      data: {
        displayId: generateTransactionDisplayId(),
        studentId: original.studentId,
        campusId: original.campusId,
        amount: original.amount,
        method: original.method,
        status: "SUCCESS",
        recordedByUserId: actorUserId,
        reversalOfTransactionId: original.id,
        items: { create: [{ label: `Reversal of ${original.displayId}`, amount: Number(original.amount) }] },
      },
    });

    for (const application of original.invoiceApplications) {
      await recomputeInvoiceStatus(tx, application.invoiceId);
    }
    await syncStudentFeeStatusCache(tx, original.studentId);

    return tx.feeTransaction.findUnique({ where: { id: created.id }, include: { items: true, student: true } });
  });

  await writeAuditLog({ actorUserId, action: "REVERSE_TRANSACTION", entityType: "FeeTransaction", entityId: original.id, afterData: { reversalTransactionId: reversal.id }, req });
  return serializeTransaction(reversal);
}

async function listTransactions(query, campusScope) {
  const effectiveCampusId = resolveCampusFilter(campusScope, query.campusId);
  const where = {
    ...(effectiveCampusId ? { campusId: effectiveCampusId } : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.status ? { status: query.status } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.feeTransaction.findMany({
      where,
      include: { items: true, student: true },
      orderBy: query.sortBy ? { [query.sortBy]: query.sortDir } : { paidAt: "desc" },
      ...toPrismaPage(query),
    }),
    prisma.feeTransaction.count({ where }),
  ]);
  return { data: rows.map(serializeTransaction), meta: buildMeta(query, total) };
}

async function getTransactionById(id, campusScope) {
  const txn = await prisma.feeTransaction.findUnique({ where: { id }, include: { items: true, student: true } });
  if (!txn) throw AppError.notFound("Transaction not found.");
  // FeeTransaction carries its own campusId — without this check a
  // campus-scoped fee clerk could pull any campus's receipt by id.
  assertInCampusScope(txn, campusScope, "Transaction");
  return serializeTransaction(txn);
}

// ---------------------------------------------------------------------------
// Self-service (student's own receipts, or a guardian's children's)
// ---------------------------------------------------------------------------

/** A student's own fee transactions, or — for a guardian — any one of
 * their children's (optionally narrowed to one via `studentIdFilter`).
 * Ownership is resolved server-side from the caller's own account, same as
 * every other "my ..." endpoint — never trusts a caller-supplied id beyond
 * checking it against what getMyOrChildStudentIds actually returns. */
async function getMyFeeTransactions(callerUserId, studentIdFilter) {
  const allowedIds = await getMyOrChildStudentIds(callerUserId);
  if (allowedIds.length === 0) return [];
  if (studentIdFilter && !allowedIds.includes(studentIdFilter)) {
    throw AppError.forbidden("You can only view your own fee records.");
  }
  const rows = await prisma.feeTransaction.findMany({
    where: { studentId: studentIdFilter ?? { in: allowedIds } },
    include: { items: true, student: true },
    orderBy: { paidAt: "desc" },
    take: 100,
  });
  return rows.map(serializeTransaction);
}

/** A single transaction, but only if it belongs to the caller themselves or
 * one of their children — 404s otherwise (never a 403 here, so a guessed
 * id can't be used to confirm another family's transaction even exists). */
async function getMyFeeTransactionById(transactionId, callerUserId) {
  const allowedIds = await getMyOrChildStudentIds(callerUserId);
  const txn = await prisma.feeTransaction.findUnique({ where: { id: transactionId }, include: { items: true, student: true } });
  if (!txn || !allowedIds.includes(txn.studentId)) throw AppError.notFound("Transaction not found.");
  return serializeTransaction(txn);
}

// ---------------------------------------------------------------------------
// Overview / analytics
// ---------------------------------------------------------------------------

async function getFeeOverview(campusScope, queryCampusId) {
  const effectiveCampusId = resolveCampusFilter(campusScope, queryCampusId);
  const campusWhere = effectiveCampusId ? { campusId: effectiveCampusId } : {};
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // reversalOfTransactionId: null excludes reversal audit-entries from every
  // sum below — a reversal entry carries the same positive amount as what
  // it's undoing (see reverseTransaction) so that the receipt stays
  // readable, but it isn't fresh income; counting it here would inflate
  // revenue by the reversed amount a second time (the original already
  // dropped out for having flipped to REVERSED).
  const [monthlyRevenueAgg, pendingAgg, todayAgg, todayCount] = await Promise.all([
    prisma.feeTransaction.aggregate({ where: { ...campusWhere, status: "SUCCESS", reversalOfTransactionId: null, paidAt: { gte: startOfMonth } }, _sum: { amount: true } }),
    prisma.feeInvoice.aggregate({ where: { ...campusWhere, status: { in: ["PENDING", "OVERDUE"] } }, _sum: { totalAmount: true } }),
    prisma.feeTransaction.aggregate({ where: { ...campusWhere, status: "SUCCESS", reversalOfTransactionId: null, paidAt: { gte: startOfToday } }, _sum: { amount: true } }),
    prisma.feeTransaction.count({ where: { ...campusWhere, status: "SUCCESS", reversalOfTransactionId: null, paidAt: { gte: startOfToday } } }),
  ]);

  return {
    totalMonthlyRevenue: Number(monthlyRevenueAgg._sum.amount ?? 0),
    pendingFees: Number(pendingAgg._sum.totalAmount ?? 0),
    todaysCollection: Number(todayAgg._sum.amount ?? 0),
    todaysTransactionCount: todayCount,
  };
}

async function getCollectionTrend(campusScope, monthsBack = 6, queryCampusId) {
  const effectiveCampusId = resolveCampusFilter(campusScope, queryCampusId);
  const campusWhere = effectiveCampusId ? { campusId: effectiveCampusId } : {};
  const now = new Date();
  const trend = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const agg = await prisma.feeTransaction.aggregate({
      where: { ...campusWhere, status: "SUCCESS", reversalOfTransactionId: null, paidAt: { gte: start, lt: end } },
      _sum: { amount: true },
    });
    trend.push({ month: start.toLocaleDateString("en-US", { month: "short" }), revenue: Number(agg._sum.amount ?? 0) });
  }
  return trend;
}

async function getStatusBreakdown(campusScope, queryCampusId) {
  const effectiveCampusId = resolveCampusFilter(campusScope, queryCampusId);
  const campusWhere = effectiveCampusId ? { campusId: effectiveCampusId } : {};
  const grouped = await prisma.feeInvoice.groupBy({ by: ["status"], where: campusWhere, _count: true });
  const total = grouped.reduce((sum, g) => sum + g._count, 0) || 1;
  const byStatus = Object.fromEntries(grouped.map((g) => [g.status, g._count]));
  return [
    { label: "Paid", value: Math.round(((byStatus.PAID ?? 0) / total) * 100) },
    { label: "Pending", value: Math.round(((byStatus.PENDING ?? 0) / total) * 100) },
    { label: "Overdue", value: Math.round(((byStatus.OVERDUE ?? 0) / total) * 100) },
  ];
}

/**
 * Real, persisted monthly fee ledger for a student's profile page —
 * replaces the frontend's fabricated fee-history.ts (which hashed the
 * student's id to fake 6 months of "always Paid" history). Generates any
 * missing months on the fly (idempotent — see ensureMonthlyInvoice) so a
 * student always has a real ledger to show, even before any payment has
 * been recorded against them.
 */
async function getStudentFeeHistory(studentId, monthsBack = 6, campusScope) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) throw AppError.notFound("Student not found.");
  assertInCampusScope(student, campusScope, "Student");

  const now = new Date();
  // Never shows a month before the student actually enrolled — a student
  // who joined 2 months ago should see 2 ledger rows, not a fixed trailing
  // window that includes months before they existed. Still caps at the
  // requested monthsBack for a long-enrolled student (unchanged there).
  // monthsBack === null means NO cap: the complete ledger since enrollment
  // (the profile page's "Monthly Fee Ledger" is a full history, not a
  // trailing window).
  const monthsSinceEnrollment =
    (now.getFullYear() - student.enrollmentDate.getFullYear()) * 12 + (now.getMonth() - student.enrollmentDate.getMonth()) + 1;
  const effectiveMonthsBack = monthsBack === null ? monthsSinceEnrollment : Math.min(monthsBack, Math.max(monthsSinceEnrollment, 1));

  const records = [];
  for (let i = effectiveMonthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const invoice = await ensureMonthlyInvoice(studentId, d.getFullYear(), d.getMonth() + 1);
    const paidAmount = await getInvoicePaidAmount(invoice.id);
    const lastPayment = await prisma.feeInvoicePayment.findFirst({
      where: { invoiceId: invoice.id, transaction: { status: "SUCCESS" } },
      include: { transaction: true },
      orderBy: { transaction: { paidAt: "desc" } },
    });

    records.push({
      month: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      amount: Number(invoice.totalAmount),
      status: invoice.status,
      paidOn: lastPayment ? lastPayment.transaction.paidAt : undefined,
      method: lastPayment ? lastPayment.transaction.method : undefined,
      paidAmount,
    });
  }
  return records;
}

module.exports = {
  ensureMonthlyInvoice,
  getStudentFeeHistory,
  recordPayment,
  reverseTransaction,
  listTransactions,
  getTransactionById,
  getMyFeeTransactions,
  getMyFeeTransactionById,
  getFeeOverview,
  getCollectionTrend,
  getStatusBreakdown,
  serializeTransaction,
};
