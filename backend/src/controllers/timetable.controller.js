const timetableService = require("../services/timetable.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

const getWorkingDays = asyncHandler(async (req, res) => {
  const workingDays = await timetableService.getWorkingDays();
  sendSuccess(res, 200, { workingDays });
});

const updateWorkingDays = asyncHandler(async (req, res) => {
  const workingDays = await timetableService.updateWorkingDays(req.body.workingDays, req.user.id, req);
  sendSuccess(res, 200, { workingDays });
});

const listVersions = asyncHandler(async (req, res) => {
  const versions = await timetableService.listPeriodScheduleVersions();
  sendSuccess(res, 200, versions);
});

const createVersion = asyncHandler(async (req, res) => {
  const version = await timetableService.createPeriodScheduleVersion(req.body, req.user.id, req);
  sendSuccess(res, 201, version);
});

const updateVersion = asyncHandler(async (req, res) => {
  const version = await timetableService.updatePeriodScheduleVersion(req.params.id, req.body, req.user.id, req);
  sendSuccess(res, 200, version);
});

const getClassTimetable = asyncHandler(async (req, res) => {
  const timetable = await timetableService.getClassTimetable(req.params.id, req.campusScope);
  sendSuccess(res, 200, timetable);
});

const getTeacherTimetable = asyncHandler(async (req, res) => {
  const timetable = await timetableService.getTeacherTimetable(req.params.id, req.campusScope);
  sendSuccess(res, 200, timetable);
});

const assignSlot = asyncHandler(async (req, res) => {
  const slot = await timetableService.assignSlot(req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, slot);
});

const deleteSlot = asyncHandler(async (req, res) => {
  await timetableService.deleteSlot(req.params.id, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, { id: req.params.id });
});

module.exports = {
  getWorkingDays,
  updateWorkingDays,
  listVersions,
  createVersion,
  updateVersion,
  getClassTimetable,
  getTeacherTimetable,
  assignSlot,
  deleteSlot,
};
