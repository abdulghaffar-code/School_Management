const departmentService = require("../services/department.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

const list = asyncHandler(async (req, res) => {
  const departments = await departmentService.listDepartments();
  sendSuccess(res, 200, departments);
});

const create = asyncHandler(async (req, res) => {
  const department = await departmentService.createDepartment(req.body, req.user.id, req);
  sendSuccess(res, 201, department);
});

const update = asyncHandler(async (req, res) => {
  const department = await departmentService.updateDepartment(req.params.id, req.body, req.user.id, req);
  sendSuccess(res, 200, department);
});

const remove = asyncHandler(async (req, res) => {
  await departmentService.deleteDepartment(req.params.id, req.user.id, req);
  sendSuccess(res, 200, { deleted: true });
});

module.exports = { list, create, update, remove };
