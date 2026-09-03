const dashboardService = require("../services/dashboard.service");
const activityService = require("../services/activity.service");
const alertsService = require("../services/alerts.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess, sendList } = require("../utils/apiResponse");

const getOverview = asyncHandler(async (req, res) => {
  const overview = await dashboardService.getOverview(req.campusScope, req.query.campusId);
  sendSuccess(res, 200, overview);
});

const listActivity = asyncHandler(async (req, res) => {
  const { data, meta } = await activityService.listActivity(req.query, req.campusScope);
  sendList(res, data, meta);
});

const getAlerts = asyncHandler(async (req, res) => {
  const alerts = await alertsService.getAlerts(req.campusScope, undefined, req.query.campusId);
  sendSuccess(res, 200, alerts);
});

module.exports = { getOverview, listActivity, getAlerts };
