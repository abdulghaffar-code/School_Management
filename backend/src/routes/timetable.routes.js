const express = require("express");
const timetableController = require("../controllers/timetable.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const {
  updateWorkingDaysSchema,
  createPeriodScheduleVersionSchema,
  updatePeriodScheduleVersionSchema,
  assignSlotSchema,
} = require("../validators/timetable.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

router.get(
  "/working-days",
  requirePermission("timetable", "view"),
  requirePermission("timetable.academicSchedules", "view"),
  timetableController.getWorkingDays,
);
router.put(
  "/working-days",
  requirePermission("timetable", "edit"),
  requirePermission("timetable.academicSchedules", "edit"),
  validate(updateWorkingDaysSchema),
  timetableController.updateWorkingDays,
);

router.get(
  "/period-schedule-versions",
  requirePermission("timetable", "view"),
  requirePermission("timetable.academicSchedules", "view"),
  timetableController.listVersions,
);
router.post(
  "/period-schedule-versions",
  requirePermission("timetable", "create"),
  requirePermission("timetable.academicSchedules", "create"),
  validate(createPeriodScheduleVersionSchema),
  timetableController.createVersion,
);
router.patch(
  "/period-schedule-versions/:id",
  requirePermission("timetable", "edit"),
  requirePermission("timetable.academicSchedules", "edit"),
  validate(updatePeriodScheduleVersionSchema),
  timetableController.updateVersion,
);

router.get(
  "/class-sections/:id",
  requirePermission("timetable", "view"),
  requirePermission("timetable.classAssignment", "view"),
  timetableController.getClassTimetable,
);
router.get(
  "/teachers/:id",
  requirePermission("timetable", "view"),
  requirePermission("timetable.classAssignment", "view"),
  timetableController.getTeacherTimetable,
);

router.post(
  "/slots",
  requirePermission("timetable", "edit"),
  requirePermission("timetable.classAssignment", "edit"),
  validate(assignSlotSchema),
  timetableController.assignSlot,
);
router.delete(
  "/slots/:id",
  requirePermission("timetable", "edit"),
  requirePermission("timetable.classAssignment", "edit"),
  timetableController.deleteSlot,
);

module.exports = router;
