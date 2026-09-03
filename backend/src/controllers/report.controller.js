const reportService = require("../services/report.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

const getFinancialSummary = asyncHandler(async (req, res) => {
  const rows = await reportService.getFinancialSummary(req.campusScope, req.query.monthsBack);
  sendSuccess(res, 200, rows);
});

const getAttendanceSummary = asyncHandler(async (req, res) => {
  const rows = await reportService.getAttendanceSummaryReport(req.campusScope, req.query.monthsBack);
  sendSuccess(res, 200, rows);
});

module.exports = { getFinancialSummary, getAttendanceSummary };
