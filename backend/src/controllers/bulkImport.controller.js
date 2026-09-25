const bulkImportService = require("../services/bulkImport.service");
const { AppError } = require("../utils/appError");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess } = require("../utils/apiResponse");

// One workbook per download button: the Students page asks for kind=students
// (a students-only file), the Teachers page for kind=teachers, and no kind
// keeps the legacy combined workbook with both sheets.
const TEMPLATE_KINDS = {
  students: "EWE-Students-Import-Template.xlsx",
  teachers: "EWE-Teachers-Import-Template.xlsx",
};

const template = asyncHandler(async (req, res) => {
  const kind = req.query.kind;
  if (kind !== undefined && !(kind in TEMPLATE_KINDS)) {
    throw AppError.badRequest('Unknown template kind — use "students" or "teachers".');
  }
  const include = kind ?? "both";
  const filename = TEMPLATE_KINDS[kind] ?? "EWE-Bulk-Import-Template.xlsx";

  const workbook = await bulkImportService.generateImportTemplate({ include });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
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
