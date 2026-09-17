const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const listSalariesQuerySchema = paginationQuerySchema.extend({
  campusId: z.string().trim().min(1).optional(),
  teacherId: z.string().trim().min(1).optional(),
  status: z.enum(["PAID", "PARTIALLY_PAID", "PENDING"]).optional(),
});

const paySalarySchema = z.object({
  method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "ONLINE", "CHEQUE", "OTHER"]),
  // Optional — omitting it pays the full remaining balance. A smaller
  // amount records a partial disbursement and leaves the rest pending.
  amount: z.coerce.number().positive().optional(),
});

// The bulk "Pay All" action: same method applied to every pending or
// partially-paid current-month record. Amounts aren't accepted here —
// each record always pays its own remaining balance.
const payAllSalariesSchema = z.object({
  method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "ONLINE", "CHEQUE", "OTHER"]),
});

module.exports = { listSalariesQuerySchema, paySalarySchema, payAllSalariesSchema };
