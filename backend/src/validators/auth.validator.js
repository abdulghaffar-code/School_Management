const { z } = require("zod");

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

const recoverSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
});

const verifyOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  otp: z.string().length(6, "Enter the 6-digit code."),
});

const resetPasswordSchema = z.object({
  resetToken: z.string().min(1, "resetToken is required."),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password is too long."),
});

const magicLoginSchema = z.object({
  token: z.string().min(1, "token is required."),
});

// Shape-only: WHETHER currentPassword is required depends on the caller's
// mustChangePassword flag (the first-login flow has no user-chosen password
// to re-verify yet) — that business rule lives in auth.service.js,
// same pattern as updateMyProfileSchema.
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).optional(),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password is too long."),
});

module.exports = {
  loginSchema,
  recoverSchema,
  verifyOtpSchema,
  resetPasswordSchema,
  magicLoginSchema,
  changePasswordSchema,
};
