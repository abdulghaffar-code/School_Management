const roleService = require("../services/role.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

const list = asyncHandler(async (req, res) => {
  const roles = await roleService.listRoles();
  sendSuccess(res, 200, roles);
});

const listModules = asyncHandler(async (req, res) => {
  const modules = await roleService.listPermissionModules();
  sendSuccess(res, 200, modules);
});

const getOne = asyncHandler(async (req, res) => {
  const role = await roleService.getRoleById(req.params.id);
  sendSuccess(res, 200, role);
});

const create = asyncHandler(async (req, res) => {
  const role = await roleService.createRole(req.body, req.user.id, req);
  sendSuccess(res, 201, role);
});

const update = asyncHandler(async (req, res) => {
  const role = await roleService.updateRole(req.params.id, req.body, req.user.id, req);
  sendSuccess(res, 200, role);
});

const remove = asyncHandler(async (req, res) => {
  await roleService.deleteRole(req.params.id, req.user.id, req);
  sendSuccess(res, 200, { deleted: true });
});

const updatePermissionsBatch = asyncHandler(async (req, res) => {
  const roles = await roleService.updatePermissionsBatch(req.body, req.user.id, req);
  sendSuccess(res, 200, roles);
});

module.exports = { list, getOne, create, update, remove, listModules, updatePermissionsBatch };
