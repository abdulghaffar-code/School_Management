const messagingService = require("../services/messaging.service");
const { asyncHandler } = require("../utils/asyncHandler");
const { sendSuccess, sendList } = require("../utils/apiResponse");

const sendBroadcast = asyncHandler(async (req, res) => {
  const broadcast = await messagingService.sendBroadcast(req.body, req.user, req);
  sendSuccess(res, 201, broadcast);
});

const listBroadcasts = asyncHandler(async (req, res) => {
  const { data, meta } = await messagingService.listBroadcasts(req.query, req.campusScope);
  sendList(res, data, meta);
});

const sendContactMessage = asyncHandler(async (req, res) => {
  const message = await messagingService.sendContactMessage(req.body, req.user, req, req.campusScope);
  sendSuccess(res, 201, message);
});

const inbox = asyncHandler(async (req, res) => {
  const [messages, officeContact] = await Promise.all([
    messagingService.listMyMessages(req.user.id),
    messagingService.getOfficeContact(req.user.campusId),
  ]);
  sendSuccess(res, 200, { messages, officeContact });
});

const myBroadcasts = asyncHandler(async (req, res) => {
  const deliveries = await messagingService.listMyBroadcastDeliveries(req.user.id);
  sendSuccess(res, 200, deliveries);
});

module.exports = { sendBroadcast, listBroadcasts, sendContactMessage, inbox, myBroadcasts };
