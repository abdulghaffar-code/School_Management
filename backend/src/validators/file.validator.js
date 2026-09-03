const { z } = require("zod");

const uploadFileSchema = z.object({
  purpose: z.enum(["RECEIPT", "STUDENT_DOCUMENT", "TEACHER_DOCUMENT", "PROFILE_PHOTO", "OTHER"]),
  relatedStudentId: z.string().trim().min(1).optional(),
  relatedTeacherId: z.string().trim().min(1).optional(),
  isPublic: z.coerce.boolean().optional().default(false),
});

module.exports = { uploadFileSchema };
