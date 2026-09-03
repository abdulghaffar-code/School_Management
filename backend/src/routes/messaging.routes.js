const express = require("express");
const messagingController = require("../controllers/messaging.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const { sendBroadcastSchema, listBroadcastsQuerySchema, sendContactMessageSchema } = require("../validators/messaging.validator");
const { roleHasPermission } = require("../services/permission.service");
const { AppError } = require("../utils/appError");
const { asyncHandler } = require("../utils/asyncHandler");

const router = express.Router();

router.use(authenticate, scopeCampus);

router.get(
  "/broadcasts",
  requirePermission("messaging", "view"),
  requirePermission("settings.messageSetup", "view"),
  validate(listBroadcastsQuerySchema, "query"),
  messagingController.listBroadcasts,
);
router.post(
  "/broadcasts",
  requirePermission("messaging", "create"),
  requirePermission("settings.messageSetup", "create"),
  validate(sendBroadcastSchema),
  messagingController.sendBroadcast,
);
// "Contact Guardian"/"Contact Teacher" (a 1:1 message sent from a student's
// or teacher's profile page) are shown as their own sub-features under the
// Student/Teacher Management modules, even though they're sent through
// this same generic messaging:create-gated endpoint as any other 1:1
// message — so the extra check below only applies when the validated body
// actually names a student/teacher (aboutStudentId/aboutTeacherId), and is
// a no-op for a plain "Contact Person"/"Contact School Office" message.
const requireContactSubFeature = asyncHandler(async (req, res, next) => {
  if (req.body.aboutStudentId) {
    const allowed = await roleHasPermission(req.user.role, "students.contactGuardian", "view");
    if (!allowed) throw AppError.forbidden('Your role does not have "view" access to "students.contactGuardian".');
  } else if (req.body.aboutTeacherId) {
    const allowed = await roleHasPermission(req.user.role, "teachers.contactTeacher", "view");
    if (!allowed) throw AppError.forbidden('Your role does not have "view" access to "teachers.contactTeacher".');
  }
  next();
});
router.post(
  "/contact",
  requirePermission("messaging", "create"),
  validate(sendContactMessageSchema),
  requireContactSubFeature,
  messagingController.sendContactMessage,
);
// Self-service: reading one's own inbox isn't gated by the "messaging"
// module permission — that permission is about composing broadcasts, and
// every authenticated user should be able to see messages sent to them
// (same reasoning as /students/me).
router.get("/inbox", messagingController.inbox);
// Self-service, same reasoning as /inbox above.
router.get("/my-broadcasts", messagingController.myBroadcasts);

module.exports = router;
