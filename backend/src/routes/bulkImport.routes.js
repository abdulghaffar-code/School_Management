const express = require("express");
const bulkImportController = require("../controllers/bulkImport.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { uploadSpreadsheet } = require("../middleware/uploadSpreadsheet");
const { roleHasPermission } = require("../services/permission.service");
const { AppError } = require("../utils/appError");
const { asyncHandler } = require("../utils/asyncHandler");

const router = express.Router();

router.use(authenticate);

/**
 * Passes if the current role has ANY of the given (moduleKey, action)
 * pairs — requirePermission alone only supports AND-chaining (every
 * middleware in the chain must pass). Needed for the template download,
 * which should be reachable by whichever of students:create / teachers:
 * create the caller actually has, not necessarily both.
 */
function requireAnyPermission(checks) {
  return asyncHandler(async (req, res, next) => {
    for (const [moduleKey, action] of checks) {
      if (await roleHasPermission(req.user.role, moduleKey, action)) return next();
    }
    throw AppError.forbidden("Your role does not have permission to import students or teachers.");
  });
}

router.get("/template", requireAnyPermission([["students", "create"], ["teachers", "create"]]), bulkImportController.template);

// Grade/ClassSection may be auto-created on the fly, so this is gated the
// same way the equivalent single-entity create routes are layered
// (students.routes.js + classSections.routes.js + grades.routes.js).
router.post(
  "/students",
  requirePermission("students", "create"),
  requirePermission("students.classSections", "create"),
  requirePermission("students.academicStructure", "create"),
  uploadSpreadsheet.single("file"),
  bulkImportController.importStudents,
);

// Department/Subjects may be auto-created on the fly, layered the same
// way as departments.routes.js + grades.routes.js.
router.post(
  "/teachers",
  requirePermission("teachers", "create"),
  requirePermission("settings.departments", "create"),
  requirePermission("students.academicStructure", "create"),
  uploadSpreadsheet.single("file"),
  bulkImportController.importTeachers,
);

module.exports = router;
