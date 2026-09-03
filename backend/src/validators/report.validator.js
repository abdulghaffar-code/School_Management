const { z } = require("zod");

const reportQuerySchema = z.object({
  monthsBack: z.coerce.number().int().min(1).max(24).default(6),
});

module.exports = { reportQuerySchema };
