const express = require("express");
const teacherController = require("../controllers/teacher.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const {
  createTeacherSchema,
  updateTeacherSchema,
  transferTeacherCampusSchema,
  listTeachersQuerySchema,
} = require("../validators/teacher.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

router.get("/", requirePermission("teachers", "view"), validate(listTeachersQuerySchema, "query"), teacherController.list);
// Registered before "/:id" so "me" isn't swallowed as an :id param. No
// "teachers:view" gate here on purpose — that permission governs looking
// up *other* teachers, and the teacher role is never granted it. Seeing
// one's own record is a plain self-service action any authenticated
// teacher gets, independent of the admin-facing "teachers" module.
router.get("/me", teacherController.me);
// Same self-service reasoning as /me: the teacher role has no "payroll"
// permission at all, so seeing one's own payslips can't be gated on it —
// ownership is enforced in the service by resolving the teacherId from
// req.user.id, never from a caller-supplied id.
router.get("/me/salary-history", teacherController.mySalaryHistory);
router.get("/me/salary-history/:recordId", teacherController.mySalaryRecord);
router.get("/:id", requirePermission("teachers", "view"), teacherController.getOne);
router.get("/:id/attendance", requirePermission("attendance", "view"), teacherController.attendanceSummary);
router.get(
  "/:id/salary-history",
  requirePermission("payroll", "view"),
  requirePermission("payroll.salaryHistory", "view"),
  teacherController.salaryHistory,
);
router.get(
  "/:id/salary-amount-history",
  requirePermission("payroll", "view"),
  requirePermission("payroll.salaryHistory", "view"),
  teacherController.salaryAmountHistory,
);
router.post("/", requirePermission("teachers", "create"), validate(createTeacherSchema), teacherController.create);
router.patch("/:id", requirePermission("teachers", "edit"), validate(updateTeacherSchema), teacherController.update);
router.post(
  "/:id/transfer-campus",
  requirePermission("teachers", "edit"),
  validate(transferTeacherCampusSchema),
  teacherController.transferCampus,
);
router.patch("/:id/archive", requirePermission("teachers", "delete"), teacherController.archive);

module.exports = router;
