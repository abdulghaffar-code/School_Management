const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const attendanceStatusEnum = z.enum(["PRESENT", "ABSENT", "LATE", "LEAVE"]);

const markStudentAttendanceSchema = z.object({
  classSectionId: z.string().trim().min(1, "Class is required."),
  date: z.coerce.date(),
  marks: z
    .array(z.object({ studentId: z.string().trim().min(1), status: attendanceStatusEnum, remarks: z.string().trim().optional() }))
    .min(1, "At least one student mark is required."),
});

const updateStudentAttendanceSchema = z.object({
  status: attendanceStatusEnum,
  remarks: z.string().trim().optional(),
});

const markTeacherAttendanceSchema = z.object({
  date: z.coerce.date(),
  marks: z
    .array(z.object({ teacherId: z.string().trim().min(1), status: attendanceStatusEnum, remarks: z.string().trim().optional() }))
    .min(1, "At least one teacher mark is required."),
});

const listStudentAttendanceQuerySchema = paginationQuerySchema.extend({
  classSectionId: z.string().trim().min(1).optional(),
  studentId: z.string().trim().min(1).optional(),
  date: z.coerce.date().optional(),
  // Date-range variant (from/to) — the mark-attendance page uses it to
  // color every day of the visible calendar month that has records.
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  campusId: z.string().trim().min(1).optional(),
});

const listTeacherAttendanceQuerySchema = paginationQuerySchema.extend({
  teacherId: z.string().trim().min(1).optional(),
  date: z.coerce.date().optional(),
  campusId: z.string().trim().min(1).optional(),
});

module.exports = {
  markStudentAttendanceSchema,
  updateStudentAttendanceSchema,
  markTeacherAttendanceSchema,
  listStudentAttendanceQuerySchema,
  listTeacherAttendanceQuerySchema,
};
