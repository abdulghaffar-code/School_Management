const express = require("express");
const salaryController = require("../controllers/salary.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const { listSalariesQuerySchema, paySalarySchema, payAllSalariesSchema } = require("../validators/salary.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

// Payroll is its own permission module, deliberately separate from "fee" —
// a role with student-fee visibility (e.g. a teacher collecting fees)
// should not automatically see every colleague's salary.
router.get("/", requirePermission("payroll", "view"), validate(listSalariesQuerySchema, "query"), salaryController.list);
router.get("/overview", requirePermission("payroll", "view"), salaryController.overview);
router.post(
  "/:recordId/pay",
  requirePermission("payroll", "create"),
  requirePermission("payroll.paySalary", "create"),
  validate(paySalarySchema),
  salaryController.pay,
);
// Bulk "Pay All" — one segment ("/pay-all"), so it can't be shadowed by
// "/:recordId/pay" (two segments); kept adjacent for readability.
router.post(
  "/pay-all",
  requirePermission("payroll", "create"),
  requirePermission("payroll.paySalary", "create"),
  validate(payAllSalariesSchema),
  salaryController.payAll,
);

module.exports = router;
