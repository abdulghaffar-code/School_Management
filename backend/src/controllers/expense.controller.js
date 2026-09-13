const expenseService = require("../services/expense.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendList, sendSuccess } = require("../utils/apiResponse");

const list = asyncHandler(async (req, res) => {
  const { data, meta } = await expenseService.listExpenses(req.query, req.campusScope);
  sendList(res, data, meta);
});

const create = asyncHandler(async (req, res) => {
  const expense = await expenseService.createExpense(req.body, req.user.id, req);
  sendSuccess(res, 201, expense);
});

const reverse = asyncHandler(async (req, res) => {
  const expense = await expenseService.reverseExpense(req.params.id, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, expense);
});

module.exports = { list, create, reverse };
