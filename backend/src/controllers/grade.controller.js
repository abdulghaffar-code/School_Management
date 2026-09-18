const gradeService = require("../services/grade.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

const list = asyncHandler(async (req, res) => {
  const grades = await gradeService.listGrades(req.campusScope, req.query.campusId);
  sendSuccess(res, 200, grades);
});

const getOne = asyncHandler(async (req, res) => {
  const grade = await gradeService.getGradeById(req.params.id, req.campusScope);
  sendSuccess(res, 200, grade);
});

const create = asyncHandler(async (req, res) => {
  const grade = await gradeService.createGrade(req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 201, grade);
});

const update = asyncHandler(async (req, res) => {
  const grade = await gradeService.updateGrade(req.params.id, req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, grade);
});

const trashList = asyncHandler(async (req, res) => {
  const grades = await gradeService.listTrashedGrades(req.campusScope, req.query.campusId);
  sendSuccess(res, 200, grades);
});

const trash = asyncHandler(async (req, res) => {
  const grade = await gradeService.trashGrade(req.params.id, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, grade);
});

const restore = asyncHandler(async (req, res) => {
  await gradeService.restoreGrade(req.params.id, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, { restored: true });
});

const permanentlyDelete = asyncHandler(async (req, res) => {
  await gradeService.permanentlyDeleteGrade(req.params.id, req.user, req, req.campusScope);
  sendSuccess(res, 200, { deleted: true });
});

module.exports = { list, getOne, create, update, trashList, trash, restore, permanentlyDelete };
