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

module.exports = router;
