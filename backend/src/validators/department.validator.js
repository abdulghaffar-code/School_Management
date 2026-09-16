const { z } = require("zod");

const createDepartmentSchema = z.object({
  name: z.string().trim().min(1, "Department name is required."),
  code: z.string().trim().min(1, "Department code is required."),
  headTeacherId: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1, "Description is required."),
});

// headTeacherId is nullable on update only — sending null unassigns the
// current head of department, while create simply omits the field.
const updateDepartmentSchema = createDepartmentSchema.partial().extend({
  headTeacherId: z.string().trim().min(1).nullable().optional(),
});

module.exports = { createDepartmentSchema, updateDepartmentSchema };
