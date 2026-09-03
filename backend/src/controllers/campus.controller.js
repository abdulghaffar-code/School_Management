const campusService = require("../services/campus.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendList, sendSuccess } = require("../utils/apiResponse");

const list = asyncHandler(async (req, res) => {
  const { data, meta } = await campusService.listCampuses(req.query);
  sendList(res, data, meta);
});

const getOne = asyncHandler(async (req, res) => {
  const campus = await campusService.getCampusById(req.params.id);
  sendSuccess(res, 200, campus);
});

const me = asyncHandler(async (req, res) => {
  const campus = await campusService.getMyCampus(req.user.campusId);
  sendSuccess(res, 200, campus);
});

const create = asyncHandler(async (req, res) => {
  const campus = await campusService.createCampus(req.body, req.user.id, req);
  sendSuccess(res, 201, campus);
});

const update = asyncHandler(async (req, res) => {
  const campus = await campusService.updateCampus(req.params.id, req.body, req.user.id, req);
  sendSuccess(res, 200, campus);
});

const archive = asyncHandler(async (req, res) => {
  const campus = await campusService.archiveCampus(req.params.id, req.user.id, req);
  sendSuccess(res, 200, campus);
});

const permanentlyDelete = asyncHandler(async (req, res) => {
  await campusService.permanentlyDeleteCampus(req.params.id, req.user, req);
  sendSuccess(res, 200, { deleted: true });
});

module.exports = { list, getOne, me, create, update, archive, permanentlyDelete };
