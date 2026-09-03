const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const createTeacherSchema = z.object({
  name: z.string().trim().min(1, "Full name is required."),
  gender: z.enum(["MALE", "FEMALE"]),
  departmentId: z.string().trim().min(1, "Department is required."),
  campusId: z.string().trim().min(1, "Campus is required."),
  joiningDate: z.coerce.date().optional(),
  teacherContact: z.string().trim().optional(),
  teacherEmail: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
  subjects: z.array(z.string().trim().min(1)).default([]),
  salaryAmount: z.coerce.number().min(0).default(0),
  roleId: z.string().trim().min(1, "Role is required."),
});

const updateTeacherSchema = z.object({
  name: z.string().trim().min(1).optional(),
  gender: z.enum(["MALE", "FEMALE"]).optional(),
  departmentId: z.string().trim().min(1).optional(),
  campusId: z.string().trim().min(1).optional(),
  joiningDate: z.coerce.date().optional(),
  teacherContact: z.string().trim().optional(),
  teacherEmail: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "ON_LEAVE"]).optional(),
  subjects: z.array(z.string().trim().min(1)).optional(),
  salaryAmount: z.coerce.number().min(0).optional(),
  roleId: z.string().trim().min(1).optional(),
});

const transferTeacherCampusSchema = z.object({
  targetCampusId: z.string().trim().min(1, "Target campus is required."),
});

const listTeachersQuerySchema = paginationQuerySchema.extend({
  campusId: z.string().trim().min(1).optional(),
  departmentId: z.string().trim().min(1).optional(),
  status: z.enum(["ACTIVE", "ON_LEAVE", "ARCHIVED"]).optional(),
});

module.exports = { createTeacherSchema, updateTeacherSchema, transferTeacherCampusSchema, listTeachersQuerySchema };
