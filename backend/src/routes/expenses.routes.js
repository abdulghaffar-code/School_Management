const express = require("express");
const expenseController = require("../controllers/expense.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const { createExpenseSchema, listExpensesQuerySchema } = require("../validators/fee.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

router.get(
  "/",
  requirePermission("fee", "view"),
  requirePermission("fee.expenses", "view"),
  validate(listExpensesQuerySchema, "query"),
  expenseController.list,
);
router.post(
  "/",
  requirePermission("fee", "create"),
  requirePermission("fee.expenses", "create"),
  validate(createExpenseSchema),
  expenseController.create,
);
router.post("/:id/reverse", requirePermission("fee", "delete"), requirePermission("fee.expenses", "delete"), expenseController.reverse);

module.exports = router;
