const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const CHANNEL_ENUM = z.enum(["SMS", "WHATSAPP", "IN_APP"]);

const sendBroadcastSchema = z.object({
  recipientGroupLabel: z.string().trim().min(1),
  channel: CHANNEL_ENUM,
  body: z.string().trim().min(1).max(600),
});

const listBroadcastsQuerySchema = paginationQuerySchema.extend({});

const sendContactMessageSchema = z.object({
  recipientUserId: z.string().trim().min(1),
  aboutStudentId: z.string().trim().min(1).optional(),
  aboutTeacherId: z.string().trim().min(1).optional(),
  channel: CHANNEL_ENUM,
  body: z.string().trim().min(1).max(600),
});

module.exports = { sendBroadcastSchema, listBroadcastsQuerySchema, sendContactMessageSchema };
