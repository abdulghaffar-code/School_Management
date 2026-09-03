const express = require("express");
const gradeController = require("../controllers/grade.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { createGradeSchema, updateGradeSchema } = require("../validators/grade.validator");

const router = express.Router();

router.use(authenticate);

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
