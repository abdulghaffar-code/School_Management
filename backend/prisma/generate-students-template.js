/**
 * Generates a Students-only bulk-import Excel template:
 *   backend/EWE-Students-Import-Template.xlsx
 *
 * Mirrors the backend's bulkImport.service.js template exactly (same
 * columns, same red/grey required/optional styling, same campus-scoped
 * Grade reference lists) — but with ONLY the Students sheet, so it can be
 * handed to school staff for data entry without the Teachers sheet. The
 * Instructions sheet lists your LIVE campuses and grades from the local
 * database so staff copy exact spellings.
 *
 * Run:  node backend/prisma/generate-students-template.js
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const ExcelJS = require("exceljs");
// Reuse the app's own Prisma setup (Prisma 7 needs the pg driver adapter,
// which src/config/prisma.js wires up against the .env DATABASE_URL).
const { prisma } = require("../src/config/prisma");

// Same shape as bulkImport.service.js STUDENT_COLUMNS — single source of
// truth there; this script intentionally restates them so it can run
// standalone without importing backend internals.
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

const REQUIRED_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFCC0000" } };
const REQUIRED_FONT = { bold: true, color: { argb: "FFFFFFFF" } };
const OPTIONAL_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
const OPTIONAL_FONT = { bold: true, color: { argb: "FF0F1E3C" } };

function buildStudentsSheet(workbook) {
  const sheet = workbook.addWorksheet("Students");
  sheet.columns = STUDENT_COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width }));

  const headerRow = sheet.getRow(1);
  headerRow.eachCell((cell, colNumber) => {
    const col = STUDENT_COLUMNS[colNumber - 1];
    cell.fill = col.required ? REQUIRED_FILL : OPTIONAL_FILL;
    cell.font = col.required ? REQUIRED_FONT : OPTIONAL_FONT;
    cell.alignment = { vertical: "middle" };
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  // Gender dropdown, rows 2-300 — same as the backend template.
  const genderColIndex = STUDENT_COLUMNS.findIndex((c) => c.key === "gender") + 1;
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
  return sheet;
}

async function buildInstructionsSheet(workbook) {
  const [campuses, grades] = await Promise.all([
    prisma.campus.findMany({ where: { status: "ACTIVE" }, select: { name: true }, orderBy: { name: "asc" } }),
    prisma.grade.findMany({ select: { name: true, campus: { select: { name: true } } }, orderBy: [{ campusId: "asc" }, { name: "asc" }] }).then((rows) =>
      rows.map((g) => ({ name: g.name, campusName: g.campus.name })),
    ),
  ]);

  const sheet = workbook.addWorksheet("Instructions", { properties: { tabColor: { argb: "FF2563EB" } } });
  sheet.columns = [{ width: 70 }];

  sheet.addRow(["EWE School — Students Import Template"]).font = { bold: true, size: 14 };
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
  sheet.addRow(["1. Fill in the Students sheet — one row per student."]);
  sheet.addRow(["2. Campus Name must exactly match an existing campus listed below — campuses are never created automatically."]);
  sheet.addRow(["3. Grade Name and Section are created automatically if they don't already exist under that campus."]);
  sheet.addRow(["4. Gender must be exactly MALE or FEMALE (use the dropdown)."]);
  sheet.addRow(["5. Send the filled file back to the admin, who uploads it under Students → Import from Excel."]);
  sheet.addRow([]);

  sheet.addRow(["Existing Campuses (copy the exact spelling)"]).font = { bold: true };
  if (campuses.length === 0) sheet.addRow(["(none yet)"]);
  campuses.forEach((c) => sheet.addRow([c.name]));
  sheet.addRow([]);

  sheet.addRow(["Existing Grades per Campus (new names are created automatically under that campus)"]).font = { bold: true };
  const gradesByCampus = new Map();
  for (const g of grades) {
    if (!gradesByCampus.has(g.campusName)) gradesByCampus.set(g.campusName, []);
    gradesByCampus.get(g.campusName).push(g.name);
  }
  if (gradesByCampus.size === 0) sheet.addRow(["(none yet)"]);
  for (const [campusName, names] of gradesByCampus) {
    const row = sheet.addRow([campusName, names.join(", ")]);
    row.getCell(1).font = { italic: true };
  }

  return sheet;
}

(async () => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "EWE School Management System";
  workbook.created = new Date();

  await buildInstructionsSheet(workbook);
  buildStudentsSheet(workbook);

  const outPath = path.join(__dirname, "..", "EWE-Students-Import-Template.xlsx");
  await workbook.xlsx.writeFile(outPath);
  console.log(`✓ Students-only template written to: ${outPath}`);
})()
  .catch((err) => {
    console.error("Template generation failed:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
