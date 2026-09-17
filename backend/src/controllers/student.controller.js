const studentService = require("../services/student.service");
const attendanceService = require("../services/attendance.service");
const feeService = require("../services/fee.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendList, sendSuccess } = require("../utils/apiResponse");

const list = asyncHandler(async (req, res) => {
  const { data, meta } = await studentService.listStudents(req.query, req.campusScope);
  sendList(res, data, meta);
});

const getOne = asyncHandler(async (req, res) => {
  const student = await studentService.getStudentById(req.params.id, req.campusScope);
  sendSuccess(res, 200, student);
});

const create = asyncHandler(async (req, res) => {
  const { student, credentials, emailAttempted } = await studentService.createStudent(req.body, req.user.id, req);
  sendSuccess(res, 201, { student, credentials, emailAttempted });
});

const update = asyncHandler(async (req, res) => {
  const student = await studentService.updateStudent(req.params.id, req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, student);
});

const archive = asyncHandler(async (req, res) => {
  const student = await studentService.archiveStudent(req.params.id, req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, student);
});

const unarchive = asyncHandler(async (req, res) => {
  const student = await studentService.unarchiveStudent(req.params.id, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, student);
});

const migrate = asyncHandler(async (req, res) => {
  const students = await studentService.migrateStudents(req.body.studentIds, req.body.targetClassSectionId, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, students);
});

const migrateBatch = asyncHandler(async (req, res) => {
  const summary = await studentService.migrateStudentsBatch(req.body.groups, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, summary);
});

const transferCampus = asyncHandler(async (req, res) => {
  const student = await studentService.transferStudentCampus(req.params.id, req.body, req.user, req);
  sendSuccess(res, 200, student);
});

const deletionSummary = asyncHandler(async (req, res) => {
  const summary = await studentService.getDeletionSummary(req.params.id, req.user, req.campusScope);
  sendSuccess(res, 200, summary);
});

const permanentlyDelete = asyncHandler(async (req, res) => {
  await studentService.permanentlyDeleteStudent(req.params.id, req.user, req, req.campusScope);
  sendSuccess(res, 200, { deleted: true });
});

const effectiveFee = asyncHandler(async (req, res) => {
  const fee = await studentService.getEffectiveFee(req.params.id, req.campusScope);
  sendSuccess(res, 200, fee);
});

const setFeeOverride = asyncHandler(async (req, res) => {
  const fee = await studentService.setFeeOverride(req.params.id, req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, fee);
});

const attendanceSummary = asyncHandler(async (req, res) => {
  // from/to switches to the custom-range mode: an exact present/absent
  // day count for whatever window the profile panel's "Show Details"
  // search asks for.
  if (req.query.from || req.query.to) {
    const range = await attendanceService.getStudentAttendanceRange(req.params.id, req.query.from, req.query.to, req.campusScope);
    return sendSuccess(res, 200, range);
  }
  // all=true widens the overview to the student's entire enrollment and
  // adds the year-grouped summary — the profile page's full-history view.
  const all = req.query.all === "true";
  const summary = await attendanceService.getStudentAttendanceSummary(req.params.id, 6, req.query.monthsAgo, req.campusScope, all);
  sendSuccess(res, 200, summary);
});

const feeHistory = asyncHandler(async (req, res) => {
  // null = no month cap — the profile ledger is the student's COMPLETE
  // payment history since enrollment, not a trailing 6-month window.
  const history = await feeService.getStudentFeeHistory(req.params.id, null, req.campusScope);
  sendSuccess(res, 200, history);
});

const me = asyncHandler(async (req, res) => {
  const student = await studentService.getMyStudentRecord(req.user.id);
  sendSuccess(res, 200, student);
});

const myChildren = asyncHandler(async (req, res) => {
  const students = await studentService.getMyChildren(req.user.id);
  sendSuccess(res, 200, students);
});

const myFeeTransactions = asyncHandler(async (req, res) => {
  const transactions = await feeService.getMyFeeTransactions(req.user.id, req.query.studentId);
  sendSuccess(res, 200, transactions);
});

const myFeeTransactionDetail = asyncHandler(async (req, res) => {
  const txn = await feeService.getMyFeeTransactionById(req.params.transactionId, req.user.id);
  sendSuccess(res, 200, txn);
});

module.exports = {
  list,
  getOne,
  create,
  update,
  archive,
  unarchive,
  migrate,
  migrateBatch,
  transferCampus,
  deletionSummary,
  permanentlyDelete,
  effectiveFee,
  setFeeOverride,
  attendanceSummary,
  feeHistory,
  me,
  myChildren,
  myFeeTransactions,
  myFeeTransactionDetail,
};
