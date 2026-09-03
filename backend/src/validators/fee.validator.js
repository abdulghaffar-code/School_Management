const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const recordPaymentSchema = z.object({
  studentId: z.string().trim().min(1, "Student is required."),
  amount: z.coerce.number().positive("Amount must be greater than zero."),
  method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "ONLINE", "CHEQUE", "OTHER"]),
});

const listTransactionsQuerySchema = paginationQuerySchema.extend({
  studentId: z.string().trim().min(1).optional(),
  campusId: z.string().trim().min(1).optional(),
  status: z.enum(["SUCCESS", "PENDING", "FAILED", "REVERSED"]).optional(),
});

const gradeFeeStructureSchema = z.object({
  feeHeads: z.array(
    z.object({
      label: z.string().trim().min(1, "Fee head label is required."),
      amount: z.coerce.number().min(0, "Amount cannot be negative."),
    }),
  ),
});

const createExpenseSchema = z.object({
  category: z.string().trim().min(1, "Category is required."),
  amount: z.coerce.number().positive("Amount must be greater than zero."),
  expenseDate: z.coerce.date().optional(),
  description: z.string().trim().min(1, "Description is required."),
  campusId: z.string().trim().min(1, "Campus is required."),
  receiptFileId: z.string().trim().min(1).optional(),
});

const listExpensesQuerySchema = paginationQuerySchema.extend({
  campusId: z.string().trim().min(1).optional(),
  category: z.string().trim().min(1).optional(),
});

module.exports = {
  recordPaymentSchema,
  listTransactionsQuerySchema,
  gradeFeeStructureSchema,
  createExpenseSchema,
  listExpensesQuerySchema,
};
