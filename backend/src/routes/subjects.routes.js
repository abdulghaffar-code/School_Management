const express = require("express");
const subjectController = require("../controllers/subject.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { createSubjectSchema } = require("../validators/subject.validator");

const router = express.Router();

router.use(authenticate);

router.get("/", requirePermission("students", "view"), requirePermission("students.academicStructure", "view"), subjectController.list);
router.post(
  "/",
  requirePermission("students", "create"),
  requirePermission("students.academicStructure", "create"),
  validate(createSubjectSchema),
  subjectController.create,
);

module.exports = router;
