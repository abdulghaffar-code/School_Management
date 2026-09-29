const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const createStudentSchema = z.object({
  name: z.string().trim().min(1, "Full name is required."),
  gender: z.enum(["MALE", "FEMALE"]),
  dob: z.coerce.date().optional(),
  // The date this student actually joined — gates their visibility in
  // attendance rosters (a student who joined 10 July must not appear when
  // marking 9 July). Falls back to "today" server-side when omitted, so
  // legacy callers and bulk import keep working unchanged.
  enrollmentDate: z.coerce.date().optional().refine((d) => !d || d <= new Date(), "Joining date cannot be in the future."),
  studentContact: z.string().trim().optional(),
  studentEmail: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
  guardianName: z.string().trim().optional(),
  guardianPhone: z.string().trim().optional(),
  guardianEmail: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
  campusId: z.string().trim().min(1, "Campus is required."),
  classSectionId: z.string().trim().min(1, "Class is required."),
  rollNo: z.string().trim().optional(),
  // DEPRECATED: accepted-and-ignored for API compatibility — the portal
  // account role is now ALWAYS resolved server-side to the fixed "student"
  // role (see createStudent in student.service.js). Never trusted from the
  // client: a caller could otherwise enroll a student with an email and
  // this field set to the super-admin role's id, minting a brand-new
  // super-admin login under a role the caller may not even hold.
  roleId: z.string().trim().min(1).optional(),
});

const updateStudentSchema = z.object({
  name: z.string().trim().min(1).optional(),
  dob: z.coerce.date().optional(),
  gender: z.enum(["MALE", "FEMALE"]).optional(),
  guardianName: z.string().trim().optional(),
  guardianPhone: z.string().trim().optional(),
  guardianEmail: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
  // Editable academic/ enrollment details — the Edit Profile modal shows
  // everything the enroll form does, so these move through PATCH too.
  // Campus alone is never enough to move a student (class decides the
  // campus); classSectionId must accompany a campus change.
  campusId: z.string().trim().min(1).optional(),
  classSectionId: z.string().trim().min(1).optional(),
  rollNo: z.string().trim().optional(),
  studentContact: z.string().trim().optional(),
  studentEmail: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
  enrollmentDate: z.coerce.date().optional(),
});

const migrateStudentsSchema = z.object({
  studentIds: z.array(z.string().trim().min(1)).min(1, "Select at least one student to migrate."),
  targetClassSectionId: z.string().trim().min(1, "Target class is required."),
});

const transferStudentCampusSchema = z.object({
  targetCampusId: z.string().trim().min(1, "Target campus is required."),
  targetClassSectionId: z.string().trim().min(1, "Target class is required."),
});

const migrateStudentsBatchSchema = z.object({
  groups: z
    .array(
      z.discriminatedUnion("type", [
        z.object({
          type: z.literal("PROMOTE"),
          studentIds: z.array(z.string().trim().min(1)).min(1),
          targetClassSectionId: z.string().trim().min(1),
        }),
        z.object({
          type: z.literal("GRADUATE"),
          studentIds: z.array(z.string().trim().min(1)).min(1),
        }),
      ]),
    )
    .min(1, "Nothing to migrate."),
});

const archiveStudentSchema = z.object({
  status: z.enum(["TRANSFERRED", "GRADUATED", "ARCHIVED"]),
  reason: z.string().trim().optional(),
});

const feeOverrideSchema = z.object({
  feeHeads: z.array(
    z.object({
      label: z.string().trim().min(1, "Fee head label is required."),
      amount: z.coerce.number().min(0, "Amount cannot be negative."),
    }),
  ),
});

const listStudentsQuerySchema = paginationQuerySchema.extend({
  campusId: z.string().trim().min(1).optional(),
  classSectionId: z.string().trim().min(1).optional(),
  feeStatus: z.enum(["PAID", "PENDING", "OVERDUE"]).optional(),
  status: z.enum(["ACTIVE", "TRANSFERRED", "GRADUATED", "ARCHIVED"]).optional(),
});

module.exports = {
  createStudentSchema,
  updateStudentSchema,
  migrateStudentsSchema,
  migrateStudentsBatchSchema,
  transferStudentCampusSchema,
  archiveStudentSchema,
  feeOverrideSchema,
  listStudentsQuerySchema,
};
