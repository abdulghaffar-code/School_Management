const ExcelJS = require("exceljs");
const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { logActivity } = require("./activity.service");
const studentService = require("./student.service");
const teacherService = require("./teacher.service");
const { studentImportRowSchema, teacherImportRowSchema } = require("../validators/bulkImport.validator");

// =========================================================================
// Column definitions — the single source of truth for BOTH the template
// (generateImportTemplate) and row parsing (importStudentsFromWorkbook /
// importTeachersFromWorkbook). Header text is matched case-insensitively
// when parsing, not fixed column position, so a user reordering columns in
// the workbook never breaks the import.
// =========================================================================

const STUDENT_COLUMNS = [
  { key: "name", header: "Name", required: true, width: 24 },
  { key: "gender", header: "Gender", required: true, width: 12 },
  { key: "dob", header: "Date of Birth", required: false, width: 16 },
  { key: "campusName", header: "Campus Name", required: true, width: 26 },
  { key: "gradeName", header: "Grade Name", required: true, width: 18 },
  { key: "section", header: "Section", required: true, width: 10 },
  { key: "rollNo", header: "Roll No", required: false, width: 12 },
  { key: "guardianName", header: "Guardian Name", required: false, width: 24 },
  { key: "guardianPhone", header: "Guardian Phone", required: false, width: 18 },
  { key: "guardianEmail", header: "Guardian Email", required: false, width: 26 },
  { key: "studentContact", header: "Student Contact", required: false, width: 18 },
  { key: "studentEmail", header: "Student Email", required: false, width: 26 },
];

const TEACHER_COLUMNS = [
  { key: "name", header: "Name", required: true, width: 24 },
  { key: "gender", header: "Gender", required: true, width: 12 },
  { key: "departmentName", header: "Department Name", required: true, width: 22 },
  { key: "campusName", header: "Campus Name", required: true, width: 26 },
  { key: "joiningDate", header: "Joining Date", required: false, width: 16 },
  { key: "contact", header: "Contact", required: false, width: 18 },
  { key: "email", header: "Email", required: false, width: 26 },
  { key: "subjects", header: "Subjects (comma-separated)", required: false, width: 32 },
  { key: "salaryAmount", header: "Salary Amount", required: false, width: 16 },
];

const REQUIRED_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFCC0000" } };
const REQUIRED_FONT = { bold: true, color: { argb: "FFFFFFFF" } };
const OPTIONAL_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
const OPTIONAL_FONT = { bold: true, color: { argb: "FF0F1E3C" } };

// =========================================================================
// Template generation
// =========================================================================

function buildDataSheet(workbook, sheetName, columns, { genderDropdown = true } = {}) {
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width }));

  const headerRow = sheet.getRow(1);
  headerRow.eachCell((cell, colNumber) => {
    const col = columns[colNumber - 1];
    cell.fill = col.required ? REQUIRED_FILL : OPTIONAL_FILL;
    cell.font = col.required ? REQUIRED_FONT : OPTIONAL_FONT;
    cell.alignment = { vertical: "middle" };
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  if (genderDropdown) {
    const genderColIndex = columns.findIndex((c) => c.key === "gender") + 1;
    if (genderColIndex > 0) {
      for (let row = 2; row <= 300; row++) {
        sheet.getCell(row, genderColIndex).dataValidation = {
          type: "list",
          allowBlank: false,
          formulae: ['"MALE,FEMALE"'],
          showErrorMessage: true,
          errorTitle: "Invalid Gender",
          error: "Please choose MALE or FEMALE from the dropdown.",
        };
      }
    }
  }

  return sheet;
}

function buildInstructionsSheet(workbook, { campuses, grades, departments }) {
  const sheet = workbook.addWorksheet("Instructions", { properties: { tabColor: { argb: "FF2563EB" } } });
  sheet.columns = [{ width: 55 }];

  sheet.addRow(["EWE School — Bulk Import Template"]).font = { bold: true, size: 14 };
  sheet.addRow([]);

  sheet.addRow(["Legend"]).font = { bold: true };
  const requiredLegend = sheet.addRow(["Required field — must be filled in"]);
  requiredLegend.getCell(1).fill = REQUIRED_FILL;
  requiredLegend.getCell(1).font = REQUIRED_FONT;
  const optionalLegend = sheet.addRow(["Optional field — leave blank if not applicable"]);
  optionalLegend.getCell(1).fill = OPTIONAL_FILL;
  optionalLegend.getCell(1).font = OPTIONAL_FONT;
  sheet.addRow([]);

  sheet.addRow(["How this works"]).font = { bold: true };
  sheet.addRow(["1. Fill in the Students and/or Teachers sheets — one row per person. Leave a sheet empty if you don't need it."]);
  sheet.addRow(["2. Campus Name must exactly match an existing campus listed below — campuses are never created automatically."]);
  sheet.addRow(["3. Grade Name, Section, and Department Name are created automatically if they don't already exist."]);
  sheet.addRow(["4. Gender must be exactly MALE or FEMALE (use the dropdown)."]);
  sheet.addRow(["5. Upload the filled file back on the Students page. Rows with mistakes are reported individually — the rest still import."]);
  sheet.addRow([]);

  sheet.addRow(["Existing Campuses (copy the exact spelling)"]).font = { bold: true };
  if (campuses.length === 0) sheet.addRow(["(none yet — create one first under Settings > Campuses)"]);
  campuses.forEach((c) => sheet.addRow([c.name]));
  sheet.addRow([]);

  // Grades are campus-scoped: the same class name can exist per campus with
  // its own subjects/fees, so the reference list is grouped by campus.
  sheet.addRow(["Existing Grades per Campus (new names typed in the Students sheet are created automatically under that campus)"]).font = { bold: true };
  const gradesByCampus = new Map();
  for (const g of grades) {
    if (!gradesByCampus.has(g.campusName)) gradesByCampus.set(g.campusName, []);
    gradesByCampus.get(g.campusName).push(g.name);
  }
  if (gradesByCampus.size === 0) sheet.addRow(["(none yet)"]);
  for (const [campusName, names] of gradesByCampus) {
    sheet.addRow([campusName, names.join(", ")]).font = { bold: false };
    sheet.getCell(sheet.rowCount, 1).font = { italic: true };
  }
  sheet.addRow([]);

  sheet.addRow(["Existing Departments (new names typed in the Teachers sheet are created automatically)"]).font = { bold: true };
  if (departments.length === 0) sheet.addRow(["(none yet)"]);
  departments.forEach((d) => sheet.addRow([d.name]));

  return sheet;
}

/** Builds the downloadable .xlsx template — 3 sheets (Instructions,
 * Students, Teachers), always reflecting whatever Campuses/Grades/
 * Departments currently exist so the Instructions sheet's reference lists
 * never go stale. */
async function generateImportTemplate() {
  const [campuses, grades, departments] = await Promise.all([
    prisma.campus.findMany({ where: { status: "ACTIVE" }, select: { name: true }, orderBy: { name: "asc" } }),
    prisma.grade.findMany({ select: { name: true, campus: { select: { name: true } } }, orderBy: [{ campusId: "asc" }, { name: "asc" }] }).then((rows) =>
      rows.map((g) => ({ name: g.name, campusName: g.campus.name })),
    ),
    prisma.department.findMany({ select: { name: true }, orderBy: { name: "asc" } }),
  ]);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "EWE School Management System";
  workbook.created = new Date();

  buildInstructionsSheet(workbook, { campuses, grades, departments });
  buildDataSheet(workbook, "Students", STUDENT_COLUMNS);
  buildDataSheet(workbook, "Teachers", TEACHER_COLUMNS);

  return workbook;
}

// =========================================================================
// Parsing helpers — shared by both import functions
// =========================================================================

/** Header row is matched by text (case-insensitive), not fixed position. */
function buildHeaderIndex(worksheet, columns) {
  const headerRow = worksheet.getRow(1);
  const indexByKey = {};
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const text = String(cell.value ?? "").trim().toLowerCase();
    const col = columns.find((c) => c.header.toLowerCase() === text);
    if (col) indexByKey[col.key] = colNumber;
  });
  return indexByKey;
}

/** Normalizes an exceljs cell value (which can be a plain string/number,
 * a native Date, rich text, a hyperlink object, or a formula result) down
 * to a plain string/Date/number, or undefined for a blank cell. */
function rawCellValue(row, index) {
  if (!index) return undefined;
  const value = row.getCell(index).value;
  if (value === null || value === undefined) return undefined;
  if (value instanceof Date) return value;
  if (typeof value === "object") {
    if ("richText" in value) {
      const text = value.richText.map((t) => t.text).join("").trim();
      return text || undefined;
    }
    if ("result" in value) return value.result ?? undefined; // formula
    if ("text" in value) return String(value.text).trim() || undefined; // hyperlink
    return undefined;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  return value; // number, boolean
}

function readRawRow(worksheet, headerIndex, columns, rowNumber) {
  const row = worksheet.getRow(rowNumber);
  const raw = {};
  for (const col of columns) {
    let value = rawCellValue(row, headerIndex[col.key]);
    if (col.key === "gender" && typeof value === "string") value = value.toUpperCase();
    raw[col.key] = value;
  }
  return raw;
}

function isRowEmpty(raw) {
  return Object.values(raw).every((v) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0));
}

/** Turns a caught error (AppError, Prisma error, or anything else) into a
 * short, safe-to-show message for one failed row's report line. */
function describeRowError(err) {
  if (err && err.isAppError) return err.message;
  if (err && err.code === "P2002") return "A record with this value already exists.";
  return err?.message || "Could not create this row.";
}

async function getRoleByShortCode(shortCode) {
  const role = await prisma.role.findUnique({ where: { shortCode } });
  if (!role) throw AppError.badRequest(`No "${shortCode}" role is configured in this system — cannot import.`);
  return role;
}

// =========================================================================
// Name -> ID resolution / lightweight find-or-create helpers
// =========================================================================

/** Campus must already exist — it has too many required fields (location,
 * address, city, contact, shift) to sensibly synthesize from one cell. */
async function resolveCampusByName(campusName) {
  const campus = await prisma.campus.findFirst({ where: { name: { equals: campusName, mode: "insensitive" } } });
  if (!campus) throw AppError.badRequest(`Campus "${campusName}" not found. Create it first under Settings > Campuses.`);
  return campus;
}

/** Derives a short code from a name for auto-created Grades, e.g.
 * "Grade 9" -> "G9", "Nursery" -> "NUR" — with a numeric suffix appended
 * on collision so it always stays unique. */
function deriveGradeShortCode(name, existingCodes) {
  const digits = (name.match(/\d+/) || [])[0];
  const letters = name.replace(/[^a-zA-Z]/g, "");
  let base = digits ? `${(letters[0] || "G").toUpperCase()}${digits}` : (letters.slice(0, 3).toUpperCase() || "GRD");

  let candidate = base;
  let suffix = 2;
  while (existingCodes.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

/** Lightweight find-or-create — deliberately NOT the full grade.service.js
 * createGrade (which requires feeHeads/subjects arrays a student row
 * won't have). An admin fills those in later via the normal Academic
 * Structure UI. Grades are campus-scoped, so the lookup and the new row
 * are always anchored to the row's own campus — an identical grade name
 * under a different campus is a separate Grade row with its own (initially
 * empty) subjects/fees. */
async function findOrCreateGradeByName(gradeName, campusId) {
  const existing = await prisma.grade.findFirst({ where: { campusId, name: { equals: gradeName, mode: "insensitive" } } });
  if (existing) return existing;

  const [campusGrades, maxOrder] = await Promise.all([
    prisma.grade.findMany({ where: { campusId }, select: { shortCode: true } }),
    prisma.grade.aggregate({ _max: { displayOrder: true } }),
  ]);
  const shortCode = deriveGradeShortCode(gradeName, new Set(campusGrades.map((g) => g.shortCode)));
  const digits = (gradeName.match(/\d+/) || [])[0];
  const displayOrder = digits ? Number(digits) : (maxOrder._max.displayOrder ?? 0) + 1;

  return prisma.grade.create({ data: { campusId, name: gradeName, shortCode, displayOrder } });
}

/** Mirrors classSection.service.js's createClassSection minimal shape
 * (code copied from the grade's shortCode, no room/capacity/teacher). */
async function findOrCreateClassSectionByName({ gradeId, campusId, gradeShortCode, section }) {
  const existing = await prisma.classSection.findFirst({ where: { gradeId, campusId, section } });
  if (existing) return existing;
  return prisma.classSection.create({ data: { gradeId, campusId, section, code: gradeShortCode } });
}

/** Lightweight find-or-create for Department, analogous to the Grade
 * helper above — auto-derives a short `code` and a placeholder
 * description; `headTeacherId` is left unset. */
async function findOrCreateDepartmentByName(departmentName) {
  const existing = await prisma.department.findFirst({ where: { name: { equals: departmentName, mode: "insensitive" } } });
  if (existing) return existing;

  const allDepartments = await prisma.department.findMany({ select: { code: true } });
  const codeSet = new Set(allDepartments.map((d) => d.code));
  const base = departmentName.replace(/[^a-zA-Z]/g, "").slice(0, 4).toUpperCase() || "DEPT";
  let candidate = base;
  let suffix = 2;
  while (codeSet.has(candidate)) {
    candidate = `${base}${suffix}`;
    suffix += 1;
  }

  return prisma.department.create({
    data: {
      name: departmentName,
      code: candidate,
      description: `Auto-created via bulk import on ${new Date().toISOString().slice(0, 10)}.`,
    },
  });
}

// =========================================================================
// Import — Students
// =========================================================================

/**
 * Parses the "Students" sheet and creates one Student per valid row —
 * each row is its own unit of work (validated, resolved, and created
 * independently), so a handful of bad rows never blocks the rest of a
 * large import. This deliberately departs from this codebase's other
 * "many operations, one request" endpoint (migrateStudentsBatch in
 * student.service.js, which is all-or-nothing in a single transaction) —
 * a 300-row import benefits far more from partial success than from an
 * all-or-nothing rollback over one typo.
 *
 * Reuses studentService.createStudent as-is for every successfully
 * resolved row, so guardian handling, displayId generation, per-row audit
 * log, and non-blocking welcome-email firing are all inherited for free —
 * zero duplicated business logic.
 */
async function importStudentsFromWorkbook(buffer, actorUserId, req, campusScope) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const worksheet = workbook.getWorksheet("Students");
  if (!worksheet) throw AppError.badRequest('This workbook has no "Students" sheet. Please use the downloaded template.');

  const headerIndex = buildHeaderIndex(worksheet, STUDENT_COLUMNS);
  const missingRequired = STUDENT_COLUMNS.filter((c) => c.required && !headerIndex[c.key]);
  if (missingRequired.length > 0) {
    throw AppError.badRequest(`The Students sheet is missing required column(s): ${missingRequired.map((c) => c.header).join(", ")}.`);
  }

  const studentRole = await getRoleByShortCode("student");
  const created = [];
  const failed = [];

  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const raw = readRawRow(worksheet, headerIndex, STUDENT_COLUMNS, rowNumber);
    if (isRowEmpty(raw)) continue;

    const parsed = studentImportRowSchema.safeParse(raw);
    if (!parsed.success) {
      failed.push({ row: rowNumber, name: raw.name || "(no name)", error: parsed.error.issues.map((i) => i.message).join(" ") });
      continue;
    }
    const data = parsed.data;

    try {
      const campus = await resolveCampusByName(data.campusName);
      // A campus-scoped admin may only import into their own campus — the
      // row fails individually (partial-success contract) without leaking
      // whether the named campus exists.
      if (campusScope && campus.id !== campusScope) {
        throw AppError.badRequest("Campus not in your scope.");
      }
      const grade = await findOrCreateGradeByName(data.gradeName, campus.id);
      const classSection = await findOrCreateClassSectionByName({
        gradeId: grade.id,
        campusId: campus.id,
        gradeShortCode: grade.shortCode,
        section: data.section,
      });

      const { student } = await studentService.createStudent(
        {
          name: data.name,
          gender: data.gender,
          dob: data.dob,
          studentContact: data.studentContact || undefined,
          studentEmail: data.studentEmail || undefined,
          guardianName: data.guardianName || undefined,
          guardianPhone: data.guardianPhone || undefined,
          guardianEmail: data.guardianEmail || undefined,
          campusId: campus.id,
          classSectionId: classSection.id,
          rollNo: data.rollNo || undefined,
          roleId: studentRole.id,
        },
        actorUserId,
        req,
      );
      created.push({ row: rowNumber, id: student.id, displayId: student.displayId, name: student.name });
    } catch (err) {
      failed.push({ row: rowNumber, name: data.name, error: describeRowError(err) });
    }
  }

  if (created.length > 0 || failed.length > 0) {
    await logActivity({
      title: "Bulk Student Import",
      detail: `${created.length} student(s) created, ${failed.length} failed out of ${created.length + failed.length} row(s).`,
      icon: "upload",
      actorUserId,
    });
  }

  return { summary: { total: created.length + failed.length, created: created.length, failed: failed.length }, created, failed };
}

// =========================================================================
// Import — Teachers
// =========================================================================

/** Same partial-success, reuse-the-real-create-function shape as
 * importStudentsFromWorkbook above — see that function's doc comment for
 * the full rationale. */
async function importTeachersFromWorkbook(buffer, actorUserId, req, campusScope) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const worksheet = workbook.getWorksheet("Teachers");
  if (!worksheet) throw AppError.badRequest('This workbook has no "Teachers" sheet. Please use the downloaded template.');

  const headerIndex = buildHeaderIndex(worksheet, TEACHER_COLUMNS);
  const missingRequired = TEACHER_COLUMNS.filter((c) => c.required && !headerIndex[c.key]);
  if (missingRequired.length > 0) {
    throw AppError.badRequest(`The Teachers sheet is missing required column(s): ${missingRequired.map((c) => c.header).join(", ")}.`);
  }

  const teacherRole = await getRoleByShortCode("teacher");
  const created = [];
  const failed = [];

  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const raw = readRawRow(worksheet, headerIndex, TEACHER_COLUMNS, rowNumber);
    if (isRowEmpty(raw)) continue;
    raw.subjects = typeof raw.subjects === "string" ? raw.subjects.split(",").map((s) => s.trim()).filter(Boolean) : [];

    const parsed = teacherImportRowSchema.safeParse(raw);
    if (!parsed.success) {
      failed.push({ row: rowNumber, name: raw.name || "(no name)", error: parsed.error.issues.map((i) => i.message).join(" ") });
      continue;
    }
    const data = parsed.data;

    try {
      const campus = await resolveCampusByName(data.campusName);
      if (campusScope && campus.id !== campusScope) {
        throw AppError.badRequest("Campus not in your scope.");
      }
      const department = await findOrCreateDepartmentByName(data.departmentName);

      const { teacher } = await teacherService.createTeacher(
        {
          name: data.name,
          gender: data.gender,
          departmentId: department.id,
          campusId: campus.id,
          joiningDate: data.joiningDate,
          teacherContact: data.contact || undefined,
          teacherEmail: data.email || undefined,
          subjects: data.subjects,
          salaryAmount: data.salaryAmount,
          roleId: teacherRole.id,
        },
        actorUserId,
        req,
      );
      created.push({ row: rowNumber, id: teacher.id, employeeId: teacher.employeeId, name: teacher.name });
    } catch (err) {
      failed.push({ row: rowNumber, name: data.name, error: describeRowError(err) });
    }
  }

  if (created.length > 0 || failed.length > 0) {
    await logActivity({
      title: "Bulk Teacher Import",
      detail: `${created.length} teacher(s) created, ${failed.length} failed out of ${created.length + failed.length} row(s).`,
      icon: "upload",
      actorUserId,
    });
  }

  return { summary: { total: created.length + failed.length, created: created.length, failed: failed.length }, created, failed };
}

module.exports = {
  generateImportTemplate,
  importStudentsFromWorkbook,
  importTeachersFromWorkbook,
};
