const { z } = require("zod");

const createHolidaySchema = z.object({
  date: z.coerce.date(),
  name: z.string().trim().min(1, "Holiday name is required.").max(120),
  description: z.string().trim().max(500).optional(),
});

const updateHolidaySchema = createHolidaySchema.partial();

module.exports = { createHolidaySchema, updateHolidaySchema };
