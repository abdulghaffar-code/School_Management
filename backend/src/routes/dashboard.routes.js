const express = require("express");
const { z } = require("zod");
const dashboardController = require("../controllers/dashboard.controller");
const { authenticate } = require("../middleware/authenticate");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const { paginationQuerySchema } = require("../utils/pagination");

const router = express.Router();

router.use(authenticate, scopeCampus);

// `campusId` here is a cross-campus role's own active-campus selection
// (the Topbar switcher) — never trusted over `req.campusScope`, see
// utils/campusFilter.js.
const activityQuerySchema = paginationQuerySchema.extend({
  campusId: z.string().trim().min(1).optional(),
});

// No permission gate: every authenticated role sees a dashboard scoped to
// their own campus/cross-campus access via `scopeCampus` — there is no
// separate "dashboard" module to deny, only campus scoping to enforce.
router.get("/overview", dashboardController.getOverview);
router.get("/activity", validate(activityQuerySchema, "query"), dashboardController.listActivity);
router.get("/alerts", dashboardController.getAlerts);

module.exports = router;
