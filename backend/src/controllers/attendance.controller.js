const attendanceService = require("../services/attendance.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendList, sendSuccess } = require("../utils/apiResponse");

const markStudents = asyncHandler(async (req, res) => {
  const rows = await attendanceService.markStudentAttendance(req.body, req.user, req, req.campusScope);
  sendSuccess(res, 201, rows);
});

const updateStudentMark = asyncHandler(async (req, res) => {
  const row = await attendanceService.updateStudentAttendance(req.params.id, req.body, req.user, req, req.campusScope);
  sendSuccess(res, 200, row);
});

const listStudents = asyncHandler(async (req, res) => {
  const { data, meta } = await attendanceService.listStudentAttendance(req.query, req.campusScope);
  sendList(res, data, meta);
});

const markTeachers = asyncHandler(async (req, res) => {
  const rows = await attendanceService.markTeacherAttendance(req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 201, rows);
});

const listTeachers = asyncHandler(async (req, res) => {
  const { data, meta } = await attendanceService.listTeacherAttendance(req.query, req.campusScope);
  sendList(res, data, meta);
});

const overview = asyncHandler(async (req, res) => {
  const data = await attendanceService.getAttendanceOverview(req.campusScope, req.query.campusId);
  sendSuccess(res, 200, data);
});

module.exports = { markStudents, updateStudentMark, listStudents, markTeachers, listTeachers, overview };
