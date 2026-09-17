const salaryService = require("../services/salary.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendList, sendSuccess } = require("../utils/apiResponse");

const list = asyncHandler(async (req, res) => {
  const { data, meta } = await salaryService.listSalaryRecords(req.query, req.campusScope);
  sendList(res, data, meta);
});

const overview = asyncHandler(async (req, res) => {
  const rows = await salaryService.getSalaryOverview(req.campusScope, req.query.campusId);
  sendSuccess(res, 200, rows);
});

const pay = asyncHandler(async (req, res) => {
  const record = await salaryService.paySalary(req.params.recordId, req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, record);
});

const payAll = asyncHandler(async (req, res) => {
  const summary = await salaryService.payAllSalaries(req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, summary);
});

module.exports = { list, overview, pay, payAll };
