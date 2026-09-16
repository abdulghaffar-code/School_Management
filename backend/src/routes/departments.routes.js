const express = require("express");
const departmentController = require("../controllers/department.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { createDepartmentSchema, updateDepartmentSchema } = require("../validators/department.validator");

const router = express.Router();

router.use(authenticate);

router.get("/", requirePermission("settings", "view"), requirePermission("settings.departments", "view"), departmentController.list);
router.post(
  "/",
  requirePermission("settings", "create"),
  requirePermission("settings.departments", "create"),
  validate(createDepartmentSchema),
  departmentController.create,
);
router.patch(
  "/:id",
  requirePermission("settings", "edit"),
  requirePermission("settings.departments", "edit"),
  validate(updateDepartmentSchema),
  departmentController.update,
);
router.delete(
  "/:id",
  requirePermission("settings", "delete"),
  requirePermission("settings.departments", "delete"),
  departmentController.remove,
);

module.exports = router;
