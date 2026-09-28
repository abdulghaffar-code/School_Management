const ExcelJS = require("exceljs");
const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { logActivity } = require("./activity.service");
const studentService = require("./student.service");
const teacherService = require("./teacher.service");
const { studentImportRowSchema, teacherImportRowSchema } = require("../validators/bulkImport.validator");
const { readWorkbookBuffer } = require("../utils/xlsxNormalize");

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

const MAX_DROPDOWN_ROWS = 300;

function buildDataSheet(workbook, sheetName, columns, { dropdowns = {} } = {}) {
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

  // Inline list validations (e.g. Gender's fixed MALE/FEMALE) are capped at
  // 255 characters by the xlsx format, so anything user-defined — Campus and
  // Grade names, whose combined length is unknowable at write time — goes on
  // a hidden Lists sheet instead and the validation references it by range.
  const listsSheet = workbook.addWorksheet("Lists", { state: "hidden" });
  let listCursor = 1; // next free row on the hidden Lists sheet

  for (const [key, options] of Object.entries(dropdowns)) {
    const colIndex = columns.findIndex((c) => c.key === key) + 1;
    if (colIndex === 0 || options.length === 0) continue;

    let formulae;
    // xlsx caps an inline list formula at 255 chars INCLUDING the surrounding
    // quotes — so the joined content must stay under 253 to be safe.
    if (options.every((o) => o.length > 0 && !o.includes(",")) && options.join(",").length <= 253) {
      formulae = [`"${options.join(",")}"`];
    } else {
      // One column per list (A = first dropdown key, B = next, ...) keeps
      // each range self-contained regardless of how long the names are.
      const listCol = listCursor++;
      options.forEach((o, i) => (listsSheet.getCell(i + 1, listCol).value = o));
      const colLetter = listsSheet.getColumn(listCol).letter;
      formulae = [`Lists!$${colLetter}$1:$${colLetter}$${options.length}`];
    }

    for (let row = 2; row <= MAX_DROPDOWN_ROWS; row++) {
      sheet.getCell(row, colIndex).dataValidation = {
        type: "list",
        allowBlank: false,
        formulae,
        showErrorMessage: true,
        errorTitle: "Invalid value",
        error: `Please choose one of: ${options.slice(0, 6).join(", ")}${options.length > 6 ? "…" : ""} (from the dropdown).`,
      };
    }
  }

  return sheet;
}

// Section header style shared by the Instructions sheet's tables.
const SECTION_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F1E3C" } };
const SECTION_FONT = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
const TABLE_HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };
const TABLE_HEADER_FONT = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };

/** One row of a column-guide table on the Instructions sheet: column
 * name, required/optional tag, what to write, and a copyable example. */
function addColumnGuideRow(sheet, { column, required, what, example }) {
  const row = sheet.addRow([column, required ? "REQUIRED" : "Optional", what, example]);
  row.getCell(1).font = { bold: true, size: 10 };
  const tag = row.getCell(2);
  tag.font = { bold: true, size: 9, color: { argb: required ? "FFB91C1C" : "FF64748B" } };
  tag.alignment = { horizontal: "center" };
  row.getCell(3).font = { size: 10 };
  row.getCell(3).alignment = { wrapText: true, vertical: "top" };
  row.getCell(4).font = { size: 10, italic: true, color: { argb: "FF334155" } };
  return row;
}

function startSection(sheet, title) {
  const row = sheet.addRow([title]);
  row.getCell(1).fill = SECTION_FILL;
  row.getCell(1).font = SECTION_FONT;
  return row;
}

function startTable(sheet, headers) {
  const row = sheet.addRow(headers);
  for (let i = 1; i <= headers.length; i++) {
    row.getCell(i).fill = TABLE_HEADER_FILL;
    row.getCell(i).font = TABLE_HEADER_FONT;
  }
  return row;
}

function buildInstructionsSheet(workbook, { include = "both", campuses, grades, departments }) {
  const wantStudents = include !== "teachers";
  const wantTeachers = include !== "students";
  const sheet = workbook.addWorksheet("Instructions", {
    properties: { tabColor: { argb: "FF2563EB" } },
    views: [{ showGridLines: false }],
  });
  sheet.columns = [
    { width: 24 },
    { width: 12 },
    { width: 52 },
    { width: 34 },
  ];

  // ── Header ──
  const kindLabel = include === "students" ? "Students" : include === "teachers" ? "Teachers" : "Bulk";
  const title = sheet.addRow([`EWE School — ${kindLabel} Import Template`]);
  title.getCell(1).font = { bold: true, size: 16, color: { argb: "FF0F1E3C" } };
  const fillLine =
    include === "students"
      ? "Fill the Students sheet (one row per student), then upload this file back on the Students page."
      : include === "teachers"
        ? "Fill the Teachers sheet (one row per teacher), then upload this file back on the Teachers page."
        : "Fill the Students and/or Teachers sheets (one row per person), then upload this file back on the Students or Teachers page.";
  sheet.addRow([fillLine]).font = {
    size: 10,
    italic: true,
    color: { argb: "FF475569" },
  };
  sheet.addRow([]);

  // ── How it works ──
  startSection(sheet, "HOW IT WORKS — 4 STEPS");
  const steps = [
    ["1", "", "Download is this file — check the reference lists below for exact campus/grade/department spellings.", ""],
    ["2", "", wantStudents && wantTeachers ? "Fill the Students and/or Teachers sheets. Column order doesn't matter — headers are matched by name." : `Fill the ${wantStudents ? "Students" : "Teachers"} sheet. Column order doesn't matter — headers are matched by name.`, ""],
    ["3", "", "Upload the file back and press the import button for the sheet you filled.", ""],
    ["4", "", "See the result report — rows with mistakes are listed with reasons; fix only those and re-upload.", ""],
  ];
  for (const step of steps) {
    const row = sheet.addRow(step);
    row.getCell(1).font = { bold: true, size: 10, color: { argb: "FF2563EB" } };
    row.getCell(3).font = { size: 10 };
    row.getCell(3).alignment = { wrapText: true };
  }
  const autoNote =
    wantStudents && wantTeachers
      ? "Campuses are never auto-created; Grades, Sections, Departments and Subjects ARE created automatically if new."
      : wantStudents
        ? "Campuses are never auto-created; Grades and Sections ARE created automatically if new."
        : "Campuses are never auto-created; Departments and Subjects ARE created automatically if new.";
  const partialNote = sheet.addRow(["", "", `Good to know: the import is row-by-row — a few bad rows never block the good ones. ${autoNote}`, ""]);
  partialNote.getCell(3).font = { size: 9, italic: true, color: { argb: "FF64748B" } };
  partialNote.getCell(3).alignment = { wrapText: true };
  sheet.addRow([]);

  // ── Students column guide (only in the students / combined workbook) ──
  if (wantStudents) {
    startSection(sheet, "STUDENTS SHEET — COLUMN GUIDE");
    startTable(sheet, ["Column", "", "What to write", "Example"]);
    addColumnGuideRow(sheet, { column: "Name", required: true, what: "Student's full name", example: "Ahmed Khan" });
    addColumnGuideRow(sheet, { column: "Gender", required: true, what: "Exactly MALE or FEMALE (dropdown provided)", example: "MALE" });
    addColumnGuideRow(sheet, { column: "Campus Name", required: true, what: "Pick from the dropdown — copy EXACTLY from the campus list below — never auto-created", example: campuses[0]?.name ?? "EWE Morning School" });
    addColumnGuideRow(sheet, { column: "Grade Name", required: true, what: "Pick from the dropdown of existing classes — new names are auto-created under that campus", example: "Grade 6" });
    addColumnGuideRow(sheet, { column: "Section", required: true, what: "1–2 letters, lower-case becomes UPPER", example: "A" });
    addColumnGuideRow(sheet, { column: "Date of Birth", required: false, what: "Any Excel date format", example: "15-Mar-2012" });
    addColumnGuideRow(sheet, { column: "Roll No", required: false, what: "Number or text", example: "12" });
    addColumnGuideRow(sheet, { column: "Guardian Name", required: false, what: "Parent/guardian full name", example: "Imran Khan" });
    addColumnGuideRow(sheet, { column: "Guardian Phone", required: false, what: "Contact number", example: "0300-1234567" });
    addColumnGuideRow(sheet, { column: "Guardian Email", required: false, what: "Must be a valid email if filled", example: "imran@example.com" });
    addColumnGuideRow(sheet, { column: "Student Contact", required: false, what: "Student's own phone", example: "0311-7654321" });
    addColumnGuideRow(sheet, { column: "Student Email", required: false, what: "Valid email if filled — creates a student login", example: "ahmed@example.com" });
    sheet.addRow([]);
  }

  // ── Teachers column guide (only in the teachers / combined workbook) ──
  if (wantTeachers) {
    startSection(sheet, "TEACHERS SHEET — COLUMN GUIDE");
    startTable(sheet, ["Column", "", "What to write", "Example"]);
    addColumnGuideRow(sheet, { column: "Name", required: true, what: "Teacher's full name", example: "Zainab Qureshi" });
    addColumnGuideRow(sheet, { column: "Gender", required: true, what: "Exactly MALE or FEMALE (dropdown provided)", example: "FEMALE" });
    addColumnGuideRow(sheet, { column: "Department Name", required: true, what: "Existing department, or a new name (auto-created)", example: departments[0]?.name ?? "Islamic Studies Department" });
    addColumnGuideRow(sheet, { column: "Campus Name", required: true, what: "Pick from the dropdown — copy EXACTLY from the campus list below — never auto-created", example: campuses[0]?.name ?? "EWE Morning School" });
    addColumnGuideRow(sheet, { column: "Joining Date", required: false, what: "Any Excel date format", example: "15-Jan-2024" });
    addColumnGuideRow(sheet, { column: "Contact", required: false, what: "Phone number", example: "0300-000-1008" });
    addColumnGuideRow(sheet, { column: "Email", required: false, what: "Valid email — creates a teacher login (must not already exist)", example: "zainab@example.com" });
    addColumnGuideRow(sheet, { column: "Subjects", required: false, what: "Comma-separated — new subjects are auto-created", example: "Islamiat, Pak Studies" });
    addColumnGuideRow(sheet, { column: "Salary Amount", required: false, what: "Number only, no text (0 or blank allowed)", example: "37000" });
    sheet.addRow([]);
  }

  // ── Reference lists (live data) ──
  startSection(sheet, "REFERENCE — COPY EXACT SPELLINGS FROM HERE (Campus & Grade also have dropdowns in the data sheets)");

  const campusHeader = sheet.addRow(["Campuses (must match exactly)"]);
  campusHeader.getCell(1).font = { bold: true, size: 10 };
  if (campuses.length === 0) sheet.addRow(["(none yet — create one first under Settings > Campuses)"]).font = { italic: true, size: 10 };
  campuses.forEach((c) => sheet.addRow([c.name]).font = { size: 10 });
  sheet.addRow([]);

  // Grades are campus-scoped: the same class name can exist per campus with
  // its own subjects/fees, so the reference list is grouped by campus.
  // Only shown in the students / combined workbook — teacher rows never
  // reference grades.
  if (wantStudents) {
    const gradeHeader = sheet.addRow(["Grades per Campus (new names in the Students sheet are auto-created)"]);
    gradeHeader.getCell(1).font = { bold: true, size: 10 };
    const gradesByCampus = new Map();
    for (const g of grades) {
      if (!gradesByCampus.has(g.campusName)) gradesByCampus.set(g.campusName, []);
      gradesByCampus.get(g.campusName).push(g.name);
    }
    if (gradesByCampus.size === 0) sheet.addRow(["(none yet)"]).font = { italic: true, size: 10 };
    for (const [campusName, names] of gradesByCampus) {
      const row = sheet.addRow([campusName, "", names.join(", ")]);
      row.getCell(1).font = { italic: true, bold: true, size: 10 };
      row.getCell(3).font = { size: 10 };
      row.getCell(3).alignment = { wrapText: true };
    }
    sheet.addRow([]);
  }

  if (wantTeachers) {
    const deptHeader = sheet.addRow(["Departments (new names in the Teachers sheet are auto-created)"]);
    deptHeader.getCell(1).font = { bold: true, size: 10 };
    if (departments.length === 0) sheet.addRow(["(none yet)"]).font = { italic: true, size: 10 };
    departments.forEach((d) => sheet.addRow([d.name]).font = { size: 10 });
  }

  return sheet;
}

/** Builds the downloadable .xlsx template — an Instructions sheet plus one
 * data sheet per requested entity (`include`: "students", "teachers", or
 * "both" for the legacy combined workbook), always reflecting whatever
 * Campuses/Grades/Departments currently exist so the Instructions sheet's
 * reference lists never go stale. Each section's download asks for only
 * its own kind, so the Students page hands staff a students-only file and
 * the Teachers page a teachers-only one. */
async function generateImportTemplate({ include = "both" } = {}) {
  if (!["students", "teachers", "both"].includes(include)) {
    throw AppError.badRequest("Unknown template kind — use \"students\", \"teachers\", or omit for both.");
  }
  const wantStudents = include !== "teachers";
  const wantTeachers = include !== "students";

  const [campuses, grades, departments] = await Promise.all([
    prisma.campus.findMany({ where: { status: "ACTIVE" }, select: { name: true }, orderBy: { name: "asc" } }),
    wantStudents
      ? prisma.grade.findMany({ where: { deletedAt: null }, select: { name: true, campus: { select: { name: true } } }, orderBy: [{ campusId: "asc" }, { name: "asc" }] }).then((rows) =>
          rows.map((g) => ({ name: g.name, campusName: g.campus.name })),
        )
      : Promise.resolve([]),
    wantTeachers ? prisma.department.findMany({ select: { name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "EWE School Management System";
  workbook.created = new Date();

  buildInstructionsSheet(workbook, { include, campuses, grades, departments });
  // Gender is a fixed list; Campus and Grade names come from the live DB so
  // staff pick exact spellings straight from the dropdown instead of
  // hand-copying them from the Instructions sheet. Grades are campus-scoped
  // (the same class name can exist per campus), so the list carries every
  // distinct grade NAME — the import resolves the row's grade within that
  // row's campus, and the Instructions sheet's per-campus grouping remains
  // the map of which campus has which classes.
  const gradeNames = [...new Set(grades.map((g) => g.name))];
  const campusNames = campuses.map((c) => c.name);
  if (wantStudents) {
    buildDataSheet(workbook, "Students", STUDENT_COLUMNS, {
      dropdowns: {
        gender: ["MALE", "FEMALE"],
        campusName: campusNames,
        gradeName: gradeNames,
      },
    });
  }
  if (wantTeachers) {
    buildDataSheet(workbook, "Teachers", TEACHER_COLUMNS, {
      dropdowns: {
        gender: ["MALE", "FEMALE"],
        campusName: campusNames,
      },
    });
  }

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
  if (existing && existing.deletedAt) {
    // An import row referencing a trashed class revives it — the campus-unique
    // name couldn't be recreated otherwise, and students being imported into
    // the class only make sense if the class is live.
    return prisma.grade.update({ where: { id: existing.id }, data: { deletedAt: null } });
  }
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
  // readWorkbookBuffer (not a bare ExcelJS load) so workbooks saved by
  // non-standard producers (prefixed-namespace XML) still import — they
  // open fine in Excel but crash ExcelJS's parser without repair.
  const workbook = await readWorkbookBuffer(buffer);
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
  // Same repair-on-load as the students path — see readWorkbookBuffer.
  const workbook = await readWorkbookBuffer(buffer);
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
