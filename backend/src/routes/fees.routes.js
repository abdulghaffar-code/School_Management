const express = require("express");
const feeController = require("../controllers/fee.controller");
const gradeController = require("../controllers/grade.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const { recordPaymentSchema, listTransactionsQuerySchema, gradeFeeStructureSchema } = require("../validators/fee.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

router.get("/overview", requirePermission("fee", "view"), feeController.overview);
router.get("/collection-trend", requirePermission("fee", "view"), feeController.collectionTrend);
router.get("/status-breakdown", requirePermission("fee", "view"), feeController.statusBreakdown);
router.get("/transactions", requirePermission("fee", "view"), validate(listTransactionsQuerySchema, "query"), feeController.listTransactions);
router.get("/transactions/:id", requirePermission("fee", "view"), requirePermission("fee.transactionManagement", "view"), feeController.getTransaction);
router.post(
  "/transactions",
  requirePermission("fee", "create"),
  requirePermission("fee.collectPayment", "create"),
  validate(recordPaymentSchema),
  feeController.recordPayment,
);
router.post(
  "/transactions/:id/reverse",
  requirePermission("fee", "delete"),
  requirePermission("fee.transactionManagement", "delete"),
  feeController.reverseTransaction,
);

// Grade fee structure lives on the Grade model (see grade.service.js) but is
// exposed under /api/fees/structure/:gradeId to match the fee-module's own
// permission checks (fee:edit) rather than the academic-structure module's.
router.put(
  "/structure/:gradeId",
  requirePermission("fee", "edit"),
  requirePermission("students.gradeFeeSetup", "edit"),
  validate(gradeFeeStructureSchema),
  (req, res, next) => {
    req.params.id = req.params.gradeId;
    req.body = { feeHeads: req.body.feeHeads };
    gradeController.update(req, res, next);
  },
);

module.exports = router;
