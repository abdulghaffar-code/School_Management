const { z } = require("zod");

const createSubjectSchema = z.object({
  name: z.string().trim().min(1, "Subject name is required."),
  icon: z.string().trim().min(1).default("book"),
});

module.exports = { createSubjectSchema };
