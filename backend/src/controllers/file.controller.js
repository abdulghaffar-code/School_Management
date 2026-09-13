const fileService = require("../services/file.service");
const { AppError } = require("../utils/appError");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

const uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) throw AppError.badRequest("No file was uploaded.");
  const file = await fileService.saveUploadedFile(req.file, req.body, req.user.id, req.campusScope);
  sendSuccess(res, 201, file);
});

const downloadFile = asyncHandler(async (req, res) => {
  const { url } = await fileService.getFileForDownload(req.params.id, req.user, req.campusScope);
  res.redirect(url);
});

module.exports = { uploadFile, downloadFile };
