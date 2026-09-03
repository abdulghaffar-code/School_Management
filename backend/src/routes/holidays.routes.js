const express = require("express");
const holidayController = require("../controllers/holiday.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const { createHolidaySchema, updateHolidaySchema } = require("../validators/holiday.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

// Read access is deliberately gated on "attendance" (not "settings") — a
// teacher marking their own class's attendance needs to know which dates
// are blocked, and "settings" is locked to admin roles by default while
// "attendance" is not. Write access stays admin-only via "settings".
router.get("/", requirePermission("attendance", "view"), holidayController.list);
router.get("/:id", requirePermission("attendance", "view"), holidayController.getOne);
router.post("/", requirePermission("settings", "create"), validate(createHolidaySchema), holidayController.create);
router.patch("/:id", requirePermission("settings", "edit"), validate(updateHolidaySchema), holidayController.update);
router.delete("/:id", requirePermission("settings", "delete"), holidayController.remove);

module.exports = router;
