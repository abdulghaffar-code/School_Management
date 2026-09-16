const classSectionService = require("../services/classSection.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendList, sendSuccess } = require("../utils/apiResponse");

const list = asyncHandler(async (req, res) => {
  const { data, meta } = await classSectionService.listClassSections(req.query, req.campusScope);
  sendList(res, data, meta);
});

const getOne = asyncHandler(async (req, res) => {
  const section = await classSectionService.getClassSectionById(req.params.id, req.campusScope);
  sendSuccess(res, 200, section);
});

const create = asyncHandler(async (req, res) => {
  const section = await classSectionService.createClassSection(req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 201, section);
});

const update = asyncHandler(async (req, res) => {
  const section = await classSectionService.updateClassSection(req.params.id, req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, section);
});

const reorder = asyncHandler(async (req, res) => {
  await classSectionService.reorderClassSections(req.body.orderedIds, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, { reordered: true });
});

const remove = asyncHandler(async (req, res) => {
  await classSectionService.permanentlyDeleteClassSection(req.params.id, req.user, req, req.campusScope);
  sendSuccess(res, 200, { deleted: true });
});

const archive = asyncHandler(async (req, res) => {
  const section = await classSectionService.archiveClassSection(req.params.id, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, section);
});

module.exports = { list, getOne, create, update, reorder, remove, archive };
