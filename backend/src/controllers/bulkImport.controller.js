const bulkImportService = require("../services/bulkImport.service");
const { AppError } = require("../utils/appError");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

const template = asyncHandler(async (req, res) => {
  const workbook = await bulkImportService.generateImportTemplate();
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", 'attachment; filename="EWE-Bulk-Import-Template.xlsx"');
  await workbook.xlsx.write(res);
  res.end();
});

const importStudents = asyncHandler(async (req, res) => {
  if (!req.file) throw AppError.badRequest("Please attach the filled-in template file.");
  const result = await bulkImportService.importStudentsFromWorkbook(req.file.buffer, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, result);
});

const importTeachers = asyncHandler(async (req, res) => {
  if (!req.file) throw AppError.badRequest("Please attach the filled-in template file.");
  const result = await bulkImportService.importTeachersFromWorkbook(req.file.buffer, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, result);
});

module.exports = { template, importStudents, importTeachers };
