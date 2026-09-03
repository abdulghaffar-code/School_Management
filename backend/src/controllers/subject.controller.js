const subjectService = require("../services/subject.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

const list = asyncHandler(async (req, res) => {
  const subjects = await subjectService.listSubjects();
  sendSuccess(res, 200, subjects);
});

const create = asyncHandler(async (req, res) => {
  const subject = await subjectService.createSubject(req.body);
  sendSuccess(res, 201, subject);
});

module.exports = { list, create };
