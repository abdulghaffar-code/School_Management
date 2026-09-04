const { z } = require("zod");

/**
 * Row-level schemas for the Excel bulk-import feature. Deliberately
 * separate from createStudentSchema/createTeacherSchema (student.validator.js
 * / teacher.validator.js): those expect already-resolved internal IDs
 * (campusId, classSectionId, roleId, departmentId), while an Excel row can
 * only ever contain human-readable names — bulkImport.service.js resolves
 * those names to IDs (auto-creating Grade/ClassSection/Department where
 * appropriate) before ever calling the real createStudent/createTeacher.
 *
 * Each row is validated independently (see bulkImport.service.js) so one
 * malformed row never blocks the rest of the batch — this is why every
 * schema here uses safeParse-friendly shapes with clear, row-specific
 * messages rather than throwing generically.
 *
 * requiredText(): a completely blank cell parses as `undefined`, which
 * plain `z.string().min(1, "...")` rejects with Zod's generic
 * "expected string, received undefined" — never reaching the custom
 * ".min()" message at all, since the base type check fails first. Coercing
 * undefined/null to "" up front lets the real, row-specific message
 * ("Campus Name is required.", etc.) surface for a genuinely blank cell.
 */
function requiredText(message) {
  return z.preprocess((v) => v ?? "", z.string().trim().min(1, message));
}

const studentImportRowSchema = z.object({
  name: requiredText("Name is required."),
  gender: z.preprocess((v) => v ?? "", z.enum(["MALE", "FEMALE"], { message: "Gender must be MALE or FEMALE." })),
  dob: z.coerce.date().optional(),
  campusName: requiredText("Campus Name is required."),
  gradeName: requiredText("Grade Name is required."),
  section: requiredText("Section is required.").pipe(z.string().max(2, "Section must be 1-2 characters.")).transform((v) => v.toUpperCase()),
  rollNo: z.string().trim().optional(),
  guardianName: z.string().trim().optional(),
  guardianPhone: z.string().trim().optional(),
  guardianEmail: z.string().trim().toLowerCase().email("Guardian Email is not a valid email address.").optional().or(z.literal("")),
  studentContact: z.string().trim().optional(),
  studentEmail: z.string().trim().toLowerCase().email("Student Email is not a valid email address.").optional().or(z.literal("")),
});

const teacherImportRowSchema = z.object({
  name: requiredText("Name is required."),
  gender: z.preprocess((v) => v ?? "", z.enum(["MALE", "FEMALE"], { message: "Gender must be MALE or FEMALE." })),
  departmentName: requiredText("Department Name is required."),
  campusName: requiredText("Campus Name is required."),
  joiningDate: z.coerce.date().optional(),
  contact: z.string().trim().optional(),
  email: z.string().trim().toLowerCase().email("Email is not a valid email address.").optional().or(z.literal("")),
  // Comma-separated in the sheet — split into a string[] before validation
  // reaches here (see the `raw.subjects = ...` line in bulkImport.service.js).
  subjects: z.array(z.string().trim().min(1)).default([]),
  salaryAmount: z.coerce.number().min(0, "Salary Amount cannot be negative.").default(0),
});

module.exports = { studentImportRowSchema, teacherImportRowSchema };
