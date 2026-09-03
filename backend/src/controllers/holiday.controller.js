const holidayService = require("../services/holiday.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

const list = asyncHandler(async (req, res) => {
  const holidays = await holidayService.listHolidays();
  sendSuccess(res, 200, holidays);
});

const getOne = asyncHandler(async (req, res) => {
  const holiday = await holidayService.getHolidayById(req.params.id);
  sendSuccess(res, 200, holiday);
});

const create = asyncHandler(async (req, res) => {
  const holiday = await holidayService.createHoliday(req.body, req.user.id, req);
  sendSuccess(res, 201, holiday);
});

const update = asyncHandler(async (req, res) => {
  const holiday = await holidayService.updateHoliday(req.params.id, req.body, req.user.id, req);
  sendSuccess(res, 200, holiday);
});

const remove = asyncHandler(async (req, res) => {
  await holidayService.deleteHoliday(req.params.id, req.user.id, req);
  sendSuccess(res, 200, { deleted: true });
});

module.exports = { list, getOne, create, update, remove };
