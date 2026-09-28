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

// POST /users — a standalone portal login (email + role, no student or
// teacher profile attached). campusId is deliberately optional: it's only
// meaningful when the TARGET role isn't cross-campus (a Super Admin login
// always lands in "All Campuses" mode) — the service resolves and
// validates it against the caller's own scope.
const createUserSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  roleId: z.string().trim().min(1, "Role is required."),
  campusId: z.string().trim().min(1).optional(),
});

module.exports = { listUsersQuerySchema, updateUserStatusSchema, switchMyCampusSchema, updateMyProfileSchema, createUserSchema };
