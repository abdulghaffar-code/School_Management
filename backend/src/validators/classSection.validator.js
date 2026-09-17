const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const createClassSectionSchema = z
  .object({
    // Either an existing grade's id or a newGrade payload — never both.
    // gradeId is optional because the Add-Class modal legitimately omits
    // it when creating a brand-new grade inline; requiring it here made
    // every fresh-name creation die with a bare "Validation failed."
    gradeId: z.string().trim().min(1).optional(),
    campusId: z.string().trim().min(1, "Campus is required."),
    section: z.string().trim().min(1).max(2, "Section must be 1-2 characters.").transform((v) => v.toUpperCase()),
    subjectFocus: z.string().trim().optional(),
    // teacherId is deliberately absent — the homeroom teacher is derived
    // from whoever teaches period 1 (see timetable.service.js), never
    // manually set.
    room: z.string().trim().optional(),
    capacity: z.coerce.number().int().positive().optional(),
    // Inline grade creation — the Add-Class modal sends newGrade (instead
    // of gradeId) so the grade is created in the same transaction as the
    // section, in one HTTP round trip.
    newGrade: z
      .object({
        name: z.string().trim().min(1, "Grade name is required."),
        shortCode: z.string().trim().min(1),
        displayOrder: z.coerce.number().int().optional(),
      })
      .optional(),
  })
  .refine((data) => data.gradeId || data.newGrade, {
    message: "Grade is required.",
    path: ["gradeId"],
  })
  .refine((data) => !data.newGrade || !data.gradeId, {
    message: "Send either gradeId or newGrade, not both.",
    path: ["newGrade"],
  });

const reorderClassSectionsSchema = z.object({
  orderedIds: z.array(z.string().trim().min(1)).min(1, "Nothing to reorder."),
});

// PATCH — only the non-identity fields are editable. Built standalone
// rather than via createClassSectionSchema.partial() because Zod v4
// refuses .partial() on a schema carrying .refine()s (it crashed at
// require-time, taking the whole server down with it). Grade/campus
// linkage is create-only: retargeting a class to another grade would
// orphan its subject/timetable setup.
const updateClassSectionSchema = z
  .object({
    section: z
      .string()
      .trim()
      .min(1)
      .max(2, "Section must be 1-2 characters.")
      .transform((v) => v.toUpperCase())
      .optional(),
    subjectFocus: z.string().trim().optional(),
    room: z.string().trim().optional(),
    capacity: z.coerce.number().int().positive().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: "Nothing to update.", path: [] });

const listClassSectionsQuerySchema = paginationQuerySchema.extend({
  campusId: z.string().trim().min(1).optional(),
  gradeId: z.string().trim().min(1).optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

module.exports = { createClassSectionSchema, updateClassSectionSchema, reorderClassSectionsSchema, listClassSectionsQuerySchema };
