const express = require("express");
const studentController = require("../controllers/student.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const {
  createStudentSchema,
  updateStudentSchema,
  migrateStudentsSchema,
  migrateStudentsBatchSchema,
  transferStudentCampusSchema,
  archiveStudentSchema,
  feeOverrideSchema,
  listStudentsQuerySchema,
} = require("../validators/student.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

router.get("/", requirePermission("students", "view"), validate(listStudentsQuerySchema, "query"), studentController.list);
// Registered before "/:id" so "me"/"my-children" aren't swallowed as an :id param.
router.get("/me", requirePermission("students", "view"), studentController.me);
router.get("/my-children", requirePermission("students", "view"), studentController.myChildren);
router.get("/my-fee-transactions", requirePermission("fee", "view"), studentController.myFeeTransactions);
router.get("/my-fee-transactions/:transactionId", requirePermission("fee", "view"), studentController.myFeeTransactionDetail);
router.get("/:id", requirePermission("students", "view"), studentController.getOne);
router.get("/:id/effective-fee", requirePermission("students", "view"), studentController.effectiveFee);
router.get("/:id/attendance/summary", requirePermission("attendance", "view"), studentController.attendanceSummary);
router.get("/:id/fee-history", requirePermission("fee", "view"), studentController.feeHistory);
router.post("/", requirePermission("students", "create"), validate(createStudentSchema), studentController.create);
router.post(
  "/migrate",
  requirePermission("students", "edit"),
  requirePermission("students.migration", "edit"),
  validate(migrateStudentsSchema),
  studentController.migrate,
);
router.post(
  "/migrate-batch",
  requirePermission("students", "edit"),
  requirePermission("students.migration", "edit"),
  validate(migrateStudentsBatchSchema),
  studentController.migrateBatch,
);
router.post(
  "/:id/transfer-campus",
  requirePermission("students", "edit"),
  requirePermission("students.migration", "edit"),
  validate(transferStudentCampusSchema),
  studentController.transferCampus,
);
router.patch("/:id", requirePermission("students", "edit"), validate(updateStudentSchema), studentController.update);
router.patch("/:id/archive", requirePermission("students", "delete"), validate(archiveStudentSchema), studentController.archive);
router.patch("/:id/unarchive", requirePermission("students", "edit"), studentController.unarchive);
router.put("/:id/fee-override", requirePermission("fee", "edit"), validate(feeOverrideSchema), studentController.setFeeOverride);
// Route-level permission gate stays for consistency with every other route
// here, but the real "only Super Admin" authorization is the explicit
// role.shortCode check inside the service — see getDeletionSummary /
// permanentlyDeleteStudent.
router.get("/:id/deletion-summary", requirePermission("students", "delete"), studentController.deletionSummary);
router.delete("/:id", requirePermission("students", "delete"), studentController.permanentlyDelete);

module.exports = router;
