const express = require("express");
const authController = require("../controllers/auth.controller");
const { authenticate } = require("../middleware/authenticate");
const { validate } = require("../middleware/validate");
const { rateLimiter } = require("../middleware/rateLimiter");
const {
  loginSchema,
  recoverSchema,
  verifyOtpSchema,
  resetPasswordSchema,
  magicLoginSchema,
  changePasswordSchema,
} = require("../validators/auth.validator");

const router = express.Router();

const authAttemptLimiter = rateLimiter({ windowMs: 15 * 60_000, max: 10 });

// refresh/logout no longer take a body — the refresh token travels in the
// httpOnly cookie, not a client-supplied field, so there's nothing left to
// validate there.
router.post("/login", authAttemptLimiter, validate(loginSchema), authController.login);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
router.post("/logout-all", authenticate, authController.logoutAll);
// A welcome-email login link IS the login mechanism for that request, same
// rate-limit treatment as /login.
router.post("/magic-login", authAttemptLimiter, validate(magicLoginSchema), authController.magicLogin);
router.post("/change-password", authenticate, validate(changePasswordSchema), authController.changePassword);
router.post("/acknowledge-password", authenticate, authController.acknowledgePassword);
router.post("/recover", authAttemptLimiter, validate(recoverSchema), authController.recover);
router.post("/verify-otp", authAttemptLimiter, validate(verifyOtpSchema), authController.verifyOtp);
router.post("/reset-password", authAttemptLimiter, validate(resetPasswordSchema), authController.resetPassword);
router.get("/me", authenticate, authController.me);
router.get("/permissions", authenticate, authController.permissions);

module.exports = router;
