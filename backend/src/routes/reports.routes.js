const express = require("express");
const reportController = require("../controllers/report.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const { reportQuerySchema } = require("../validators/report.validator");

const router = express.Router();

router.use(authenticate, scopeCampus, requirePermission("reports", "view"));

router.get("/financial-summary", validate(reportQuerySchema, "query"), reportController.getFinancialSummary);
router.get("/attendance-summary", validate(reportQuerySchema, "query"), reportController.getAttendanceSummary);

module.exports = router;
