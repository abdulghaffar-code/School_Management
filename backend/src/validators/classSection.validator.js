const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const createClassSectionSchema = z
  .object({
    gradeId: z.string().trim().min(1, "Grade is required."),
    campusId: z.string().trim().min(1, "Campus is required."),
    section: z.string().trim().min(1).max(2, "Section must be 1-2 characters.").transform((v) => v.toUpperCase()),
    subjectFocus: z.string().trim().optional(),
    // teacherId is deliberately absent — the homeroom teacher is derived
    // from whoever teaches period 1 (see timetable.service.js), never
    // manually set.
    room: z.string().trim().optional(),
    capacity: z.coerce.number().int().positive().optional(),
    // Inline grade creation — the Add-Class modal used to make two
    // sequential HTTP round trips (create grade, then create section).
    // When newGrade is present the section is created under a grade
    // created in the same transaction; gradeId must then be omitted.
    newGrade: z
      .object({
        name: z.string().trim().min(1, "Grade name is required."),
        shortCode: z.string().trim().min(1),
        displayOrder: z.coerce.number().int().optional(),
      })
      .optional(),
  })
  .refine((data) => !data.newGrade || !data.gradeId, {
    message: "Send either gradeId or newGrade, not both.",
    path: ["newGrade"],
  });

const updateClassSectionSchema = createClassSectionSchema.partial().omit({ gradeId: true, campusId: true });

const listClassSectionsQuerySchema = paginationQuerySchema.extend({
  campusId: z.string().trim().min(1).optional(),
  gradeId: z.string().trim().min(1).optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

module.exports = { createClassSectionSchema, updateClassSectionSchema, listClassSectionsQuerySchema };
