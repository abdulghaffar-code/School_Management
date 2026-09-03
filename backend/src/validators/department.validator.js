const { z } = require("zod");

const createDepartmentSchema = z.object({
  name: z.string().trim().min(1, "Department name is required."),
  code: z.string().trim().min(1, "Department code is required."),
  headTeacherId: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1, "Description is required."),
});

const updateDepartmentSchema = createDepartmentSchema.partial();

module.exports = { createDepartmentSchema, updateDepartmentSchema };
