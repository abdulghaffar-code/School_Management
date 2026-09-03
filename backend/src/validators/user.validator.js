const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const listUsersQuerySchema = paginationQuerySchema.extend({
  campusId: z.string().trim().min(1).optional(),
  roleId: z.string().trim().min(1).optional(),
});

const updateUserStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

// `campusId: null` clears the active-campus selection — "All Campuses",
// the cross-campus-role default (User.campusId is nullable for exactly
// this reason).
const switchMyCampusSchema = z.object({
  campusId: z.string().trim().min(1).nullable(),
});

// Shape-only here — WHETHER currentPassword is actually required (i.e.
// email or newPassword is genuinely changing) depends on the caller's
// current email, which the validator doesn't have access to, so that
// business rule lives in user.service.js#updateMyProfile instead.
const updateMyProfileSchema = z.object({
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").optional(),
  currentPassword: z.string().min(1).optional(),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password is too long.")
    .optional(),
});

module.exports = { listUsersQuerySchema, updateUserStatusSchema, switchMyCampusSchema, updateMyProfileSchema };
