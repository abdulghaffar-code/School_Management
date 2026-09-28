const userService = require("../services/user.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendList, sendSuccess } = require("../utils/apiResponse");
const { setAuthCookies } = require("../utils/cookies");

const list = asyncHandler(async (req, res) => {
  const { data, meta } = await userService.listUsers(req.query, req.campusScope);
  sendList(res, data, meta);
});

const create = asyncHandler(async (req, res) => {
  const { user, credentials, emailAttempted } = await userService.createUserAccount(req.body, req.user, req, req.campusScope);
  sendSuccess(res, 201, { user, credentials, emailAttempted });
});

const updateStatus = asyncHandler(async (req, res) => {
  // The full req.user is passed (not just its id) so the service can apply
  // its campus-scope and super-admin-protection checks.
  const user = await userService.updateUserStatus(req.params.id, req.body.status, req.user, req);
  sendSuccess(res, 200, user);
});

const switchMyCampus = asyncHandler(async (req, res) => {
  const user = await userService.switchMyCampus(req.user, req.body.campusId, req);
  sendSuccess(res, 200, { user });
});

const updateMyProfile = asyncHandler(async (req, res) => {
  const { user, tokens } = await userService.updateMyProfile(req.user, req.body, req);
  // Only present when the password actually changed — that path bumps
  // tokenVersion, so this request's own cookies must be replaced with the
  // freshly re-issued pair or this very session would be logged out too.
  if (tokens) setAuthCookies(res, tokens);
  sendSuccess(res, 200, { user });
});

module.exports = { list, create, updateStatus, switchMyCampus, updateMyProfile };
