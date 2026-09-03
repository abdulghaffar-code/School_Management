const express = require("express");
const attendanceController = require("../controllers/attendance.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const {
  markStudentAttendanceSchema,
  updateStudentAttendanceSchema,
  markTeacherAttendanceSchema,
  listStudentAttendanceQuerySchema,
  listTeacherAttendanceQuerySchema,
} = require("../validators/attendance.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

router.get("/overview", requirePermission("attendance", "view"), attendanceController.overview);

router.get("/students", requirePermission("attendance", "view"), validate(listStudentAttendanceQuerySchema, "query"), attendanceController.listStudents);
router.post(
  "/students",
  requirePermission("attendance", "create"),
  requirePermission("attendance.markStudents", "create"),
  validate(markStudentAttendanceSchema),
  attendanceController.markStudents,
);
router.patch("/students/:id", requirePermission("attendance", "edit"), validate(updateStudentAttendanceSchema), attendanceController.updateStudentMark);

router.get("/teachers", requirePermission("attendance", "view"), validate(listTeacherAttendanceQuerySchema, "query"), attendanceController.listTeachers);
router.post(
  "/teachers",
  requirePermission("attendance", "create"),
  requirePermission("attendance.markTeachers", "create"),
  validate(markTeacherAttendanceSchema),
  attendanceController.markTeachers,
);

module.exports = router;
