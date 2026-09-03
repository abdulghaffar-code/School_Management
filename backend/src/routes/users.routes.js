const express = require("express");
const userController = require("../controllers/user.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const { listUsersQuerySchema, updateUserStatusSchema, switchMyCampusSchema, updateMyProfileSchema } = require("../validators/user.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

router.get(
  "/",
  requirePermission("settings", "view"),
  requirePermission("settings.userAccounts", "view"),
  validate(listUsersQuerySchema, "query"),
  userController.list,
);
// Registered before "/:id/status" so "me" isn't swallowed as an :id param.
// Both are self-scoped actions (act on the caller's own record) — no
// permission gate; switchMyCampus's own isCrossCampus check and
// updateMyProfile's own current-password check are the authorization.
router.patch("/me/campus", validate(switchMyCampusSchema), userController.switchMyCampus);
router.patch("/me/profile", validate(updateMyProfileSchema), userController.updateMyProfile);
router.patch(
  "/:id/status",
  requirePermission("settings", "edit"),
  requirePermission("settings.userAccounts", "edit"),
  validate(updateUserStatusSchema),
  userController.updateStatus,
);

module.exports = router;
