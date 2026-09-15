const { z } = require("zod");

const feeHeadInputSchema = z.object({
  id: z.string().trim().min(1).optional(), // present when editing an existing head, absent when adding a new one
  label: z.string().trim().min(1, "Fee head label is required."),
  amount: z.coerce.number().min(0, "Amount cannot be negative."),
});

const subjectRefSchema = z.object({
  name: z.string().trim().min(1, "Subject name is required."),
  icon: z.string().trim().min(1).default("book"),
});

const createGradeSchema = z
  .object({
    // Only meaningful for a cross-campus caller (their req.campusScope is
    // null, so the service takes the campus from the payload); a
    // campus-scoped caller's own campus always wins via scopeCampus
    // middleware, which rejects a body campusId pointing elsewhere.
    campusId: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1, "Grade name is required."),
    shortCode: z.string().trim().min(1, "Short code is required."),
    displayOrder: z.coerce.number().int().default(0),
    subjects: z.array(subjectRefSchema).default([]),
    feeHeads: z.array(feeHeadInputSchema).default([]),
  })
  .strict();

const updateGradeSchema = z.object({
  name: z.string().trim().min(1).optional(),
  displayOrder: z.coerce.number().int().optional(),
  subjects: z.array(subjectRefSchema).optional(),
  feeHeads: z.array(feeHeadInputSchema).optional(),
});

module.exports = { createGradeSchema, updateGradeSchema, feeHeadInputSchema, subjectRefSchema };
