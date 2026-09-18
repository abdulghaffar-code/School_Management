const express = require("express");
const gradeController = require("../controllers/grade.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const { createGradeSchema, updateGradeSchema } = require("../validators/grade.validator");

const router = express.Router();

// Grades are campus-scoped, so every route resolves req.campusScope —
// services use it to filter lists and to 404 any by-id access outside the
// caller's campus (see utils/campusFilter.js).
router.use(authenticate, scopeCampus);

router.get("/", requirePermission("students", "view"), requirePermission("students.academicStructure", "view"), gradeController.list);
// Registered before "/:id" so "trash" isn't swallowed as an :id param.
router.get("/trash", requirePermission("students", "view"), requirePermission("students.academicStructure", "view"), gradeController.trashList);
router.get("/:id", requirePermission("students", "view"), requirePermission("students.academicStructure", "view"), gradeController.getOne);
router.post(
  "/",
  requirePermission("students", "create"),
  requirePermission("students.academicStructure", "create"),
  validate(createGradeSchema),
  gradeController.create,
);
router.patch(
  "/:id",
  requirePermission("students", "edit"),
  requirePermission("students.academicStructure", "edit"),
  validate(updateGradeSchema),
  gradeController.update,
);
// Trash = reversible soft delete (no students are harmed); restore puts
// the class back. Permanent delete is the Super-Admin-only hard delete —
// the explicit role check lives in the service (mirrors students routes).
router.patch("/:id/trash", requirePermission("students", "delete"), gradeController.trash);
router.patch("/:id/restore", requirePermission("students", "edit"), gradeController.restore);
router.delete("/:id", requirePermission("students", "delete"), gradeController.permanentlyDelete);

module.exports = router;
