const express = require("express");
const roleController = require("../controllers/role.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { createRoleSchema, updateRoleSchema, batchRolePermissionsSchema } = require("../validators/role.validator");

const router = express.Router();

router.use(authenticate);
router.patch("/permissions/batch", requirePermission("settings", "edit"), requirePermission("settings.rolesAndPermissions", "edit"), validate(batchRolePermissionsSchema), roleController.updatePermissionsBatch);

router.get("/", requirePermission("settings", "view"), requirePermission("settings.rolesAndPermissions", "view"), roleController.list);
// Registered before "/:id" so "permission-modules" isn't swallowed as an
// :id param — same convention as students.routes.js's "/me".
router.get(
  "/permission-modules",
  requirePermission("settings", "view"),
  requirePermission("settings.rolesAndPermissions", "view"),
  roleController.listModules,
);
router.get("/:id", requirePermission("settings", "view"), requirePermission("settings.rolesAndPermissions", "view"), roleController.getOne);
router.post(
  "/",
  requirePermission("settings", "create"),
  requirePermission("settings.rolesAndPermissions", "create"),
  validate(createRoleSchema),
  roleController.create,
);
router.patch(
  "/:id",
  requirePermission("settings", "edit"),
  requirePermission("settings.rolesAndPermissions", "edit"),
  validate(updateRoleSchema),
  roleController.update,
);
router.delete(
  "/:id",
  requirePermission("settings", "delete"),
  requirePermission("settings.rolesAndPermissions", "delete"),
  roleController.remove,
);

module.exports = router;
