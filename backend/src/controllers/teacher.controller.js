const teacherService = require("../services/teacher.service");
const attendanceService = require("../services/attendance.service");
const salaryService = require("../services/salary.service");
const roleHasPermission = require("../services/permission.service").roleHasPermission;
const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendList, sendSuccess } = require("../utils/apiResponse");

/** Campus-scope check for any teacher-scoped read (profile, attendance,
 * salary history) requested by id — mirrors the list endpoint's
 * resolveCampusFilter, which the by-id endpoints used to skip entirely. A
 * campus-scoped caller gets a 404 (existence never confirmed) for another
 * campus's teacher; cross-campus callers pass freely. */
async function assertTeacherInScope(teacherId, campusScope) {
  if (!campusScope) return;
  const teacher = await prisma.teacher.findUnique({ where: { id: teacherId }, select: { campusId: true } });
  if (!teacher || teacher.campusId !== campusScope) {
    throw AppError.notFound("Teacher not found.");
  }
}

/** "Assign Monthly Salary" is a field-level sub-permission, not a separate
 * route — editing a teacher is otherwise governed entirely by the ordinary
 * "teachers" module gate; only changing salaryAmount specifically
 * additionally requires "payroll.assignSalary". A no-op when the request
 * doesn't touch salaryAmount at all (e.g. editing just contact info).
 * Update-only, not create: createTeacherSchema defaults salaryAmount to 0
 * when omitted, so on create the field is always present post-validation —
 * there's no way to distinguish "explicitly assigned a salary" from
 * "field defaulted", and a brand-new teacher record always needs *some*
 * salary value regardless. Gating creation itself on this sub-permission
 * would also change behavior for a hypothetical future role granted
 * teachers:create without teachers:edit, which nothing today needs. */
async function assertCanAssignSalary(req) {
  if (req.body.salaryAmount === undefined) return;
  const allowed = await roleHasPermission(req.user.role, "payroll.assignSalary", "edit");
  if (!allowed) throw AppError.forbidden('Your role does not have "edit" access to "payroll.assignSalary".');
}

const list = asyncHandler(async (req, res) => {
  const { data, meta } = await teacherService.listTeachers(req.query, req.campusScope);
  sendList(res, data, meta);
});

const getOne = asyncHandler(async (req, res) => {
  const teacher = await teacherService.getTeacherById(req.params.id, req.campusScope);
  sendSuccess(res, 200, teacher);
});

const create = asyncHandler(async (req, res) => {
  const { teacher, credentials, emailAttempted } = await teacherService.createTeacher(req.body, req.user.id, req);
  sendSuccess(res, 201, { teacher, credentials, emailAttempted });
});

const update = asyncHandler(async (req, res) => {
  await assertCanAssignSalary(req);
  const teacher = await teacherService.updateTeacher(req.params.id, req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, teacher);
});

const transferCampus = asyncHandler(async (req, res) => {
  const teacher = await teacherService.transferTeacherCampus(req.params.id, req.body, req.user, req);
  sendSuccess(res, 200, teacher);
});

const archive = asyncHandler(async (req, res) => {
  const teacher = await teacherService.archiveTeacher(req.params.id, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, teacher);
});

const attendanceSummary = asyncHandler(async (req, res) => {
  // from/to switches to the custom-range mode — the profile panel's
  // "Show Details" custom-window search, mirroring the student endpoint.
  if (req.query.from || req.query.to) {
    const range = await attendanceService.getTeacherAttendanceRange(req.params.id, req.query.from, req.query.to, req.campusScope);
    return sendSuccess(res, 200, range);
  }
  // all=true — full-history view with the year-grouped summary, mirroring
  // the student profile's attendance endpoint.
  const all = req.query.all === "true";
  const summary = await attendanceService.getTeacherAttendanceSummary(req.params.id, 6, req.query.monthsAgo, req.campusScope, all);
  sendSuccess(res, 200, summary);
});

const salaryHistory = asyncHandler(async (req, res) => {
  await assertTeacherInScope(req.params.id, req.campusScope);
  const history =
    req.query.full === "true"
      ? await salaryService.getFullTeacherSalaryHistory(req.params.id)
      : await salaryService.getTeacherSalaryHistory(req.params.id);
  sendSuccess(res, 200, history);
});

const salaryAmountHistory = asyncHandler(async (req, res) => {
  await assertTeacherInScope(req.params.id, req.campusScope);
  const history = await salaryService.getTeacherSalaryAmountHistory(req.params.id);
  sendSuccess(res, 200, history);
});

const me = asyncHandler(async (req, res) => {
  const teacher = await teacherService.getMyTeacherRecord(req.user.id);
  sendSuccess(res, 200, teacher);
});

const mySalaryHistory = asyncHandler(async (req, res) => {
  const teacher = await teacherService.getMyTeacherRecord(req.user.id);
  const history =
    req.query.full === "true"
      ? await salaryService.getFullTeacherSalaryHistory(teacher.id)
      : await salaryService.getTeacherSalaryHistory(teacher.id);
  sendSuccess(res, 200, history);
});

const mySalaryRecord = asyncHandler(async (req, res) => {
  const teacher = await teacherService.getMyTeacherRecord(req.user.id);
  const record = await salaryService.getSalaryRecordForTeacher(req.params.recordId, teacher.id);
  sendSuccess(res, 200, record);
});

module.exports = {
  list,
  getOne,
  create,
  update,
  transferCampus,
  archive,
  attendanceSummary,
  salaryHistory,
  salaryAmountHistory,
  me,
  mySalaryHistory,
  mySalaryRecord,
};
