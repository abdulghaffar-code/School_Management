const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { resolveCampusFilter, assertInCampusScope } = require("../utils/campusFilter");
const { writeAuditLog } = require("./audit.service");

function serializeExpense(expense) {
  return {
    id: expense.id,
    category: expense.category,
    amount: Number(expense.amount),
    date: expense.expenseDate,
    description: expense.description,
    campusId: expense.campusId,
    receiptFileId: expense.receiptFileId,
    reversalOfExpenseId: expense.reversalOfExpenseId,
    isReversed: expense.reversedBy != null,
  };
}

async function listExpenses(query, campusScope) {
  const effectiveCampusId = resolveCampusFilter(campusScope, query.campusId);
  const where = {
    ...(effectiveCampusId ? { campusId: effectiveCampusId } : {}),
    ...(query.category ? { category: query.category } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.expense.findMany({
      where,
      include: { reversedBy: true },
      orderBy: query.sortBy ? { [query.sortBy]: query.sortDir } : { expenseDate: "desc" },
      ...toPrismaPage(query),
    }),
    prisma.expense.count({ where }),
  ]);
  return { data: rows.map(serializeExpense), meta: buildMeta(query, total) };
}

async function createExpense(input, actorUserId, req) {
  const campus = await prisma.campus.findUnique({ where: { id: input.campusId } });
  if (!campus) throw AppError.badRequest("Selected campus does not exist.");

  const expense = await prisma.expense.create({
    data: {
      category: input.category,
      amount: input.amount,
      expenseDate: input.expenseDate ?? new Date(),
      description: input.description,
      campusId: input.campusId,
      recordedByUserId: actorUserId,
      receiptFileId: input.receiptFileId,
    },
  });

  await writeAuditLog({ actorUserId, action: "CREATE_EXPENSE", entityType: "Expense", entityId: expense.id, afterData: input, req });
  return serializeExpense(expense);
}

/** Never hard-deletes (PROJECT_RULES.md §11) — creates a linked reversal
 * record instead, mirroring the fee-transaction reversal pattern. */
async function reverseExpense(id, actorUserId, req, campusScope) {
  const original = await prisma.expense.findUnique({ where: { id }, include: { reversedBy: true } });
  if (!original) throw AppError.notFound("Expense not found.");
  // A campus-scoped accountant must not be able to reverse another
  // campus's expense by id.
  assertInCampusScope(original, campusScope, "Expense");
  if (original.reversedBy) throw AppError.conflict("This expense has already been reversed.");

  const reversal = await prisma.expense.create({
    data: {
      category: original.category,
      amount: original.amount,
      expenseDate: new Date(),
      description: `Reversal of expense recorded on ${original.expenseDate.toISOString().slice(0, 10)}: ${original.description}`,
      campusId: original.campusId,
      recordedByUserId: actorUserId,
      reversalOfExpenseId: original.id,
    },
  });

  await writeAuditLog({ actorUserId, action: "REVERSE_EXPENSE", entityType: "Expense", entityId: original.id, afterData: { reversalExpenseId: reversal.id }, req });
  return serializeExpense(reversal);
}

async function getTotalExpenses(campusScope, { from, to } = {}) {
  const where = {
    ...(campusScope ? { campusId: campusScope } : {}),
    ...(from || to ? { expenseDate: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
  };
  const agg = await prisma.expense.aggregate({ where, _sum: { amount: true } });
  return Number(agg._sum.amount ?? 0);
}

module.exports = { listExpenses, createExpense, reverseExpense, getTotalExpenses, serializeExpense };
