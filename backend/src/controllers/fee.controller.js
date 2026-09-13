const feeService = require("../services/fee.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendList, sendSuccess } = require("../utils/apiResponse");

const overview = asyncHandler(async (req, res) => {
  const data = await feeService.getFeeOverview(req.campusScope, req.query.campusId);
  sendSuccess(res, 200, data);
});

const collectionTrend = asyncHandler(async (req, res) => {
  const data = await feeService.getCollectionTrend(req.campusScope, 6, req.query.campusId);
  sendSuccess(res, 200, data);
});

const statusBreakdown = asyncHandler(async (req, res) => {
  const data = await feeService.getStatusBreakdown(req.campusScope, req.query.campusId);
  sendSuccess(res, 200, data);
});

const listTransactions = asyncHandler(async (req, res) => {
  const { data, meta } = await feeService.listTransactions(req.query, req.campusScope);
  sendList(res, data, meta);
});

const getTransaction = asyncHandler(async (req, res) => {
  const txn = await feeService.getTransactionById(req.params.id, req.campusScope);
  sendSuccess(res, 200, txn);
});

const recordPayment = asyncHandler(async (req, res) => {
  const txn = await feeService.recordPayment(req.body, req.user.id, req, req.campusScope);
  sendSuccess(res, 201, txn);
});

const reverseTransaction = asyncHandler(async (req, res) => {
  const txn = await feeService.reverseTransaction(req.params.id, req.user.id, req, req.campusScope);
  sendSuccess(res, 200, txn);
});

module.exports = { overview, collectionTrend, statusBreakdown, listTransactions, getTransaction, recordPayment, reverseTransaction };
