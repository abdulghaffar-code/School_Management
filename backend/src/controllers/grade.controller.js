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

module.exports = { list, getOne, create, update };
