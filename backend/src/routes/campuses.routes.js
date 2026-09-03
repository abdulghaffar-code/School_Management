const express = require("express");
const campusController = require("../controllers/campus.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { createCampusSchema, updateCampusSchema, listCampusesQuerySchema } = require("../validators/campus.validator");

const router = express.Router();

router.use(authenticate);

router.get("/", requirePermission("campuses", "view"), validate(listCampusesQuerySchema, "query"), campusController.list);
// Self-service, no permission gate — every logged-in user can see their
// own campus's name (e.g. the topbar badge), registered before "/:id" so
// "me" isn't swallowed as an :id param.
router.get("/me", campusController.me);
router.get("/:id", requirePermission("campuses", "view"), campusController.getOne);
router.post("/", requirePermission("campuses", "create"), validate(createCampusSchema), campusController.create);
router.patch("/:id", requirePermission("campuses", "edit"), validate(updateCampusSchema), campusController.update);
router.patch("/:id/archive", requirePermission("campuses", "delete"), campusController.archive);
// Route-level permission gate stays for consistency with every other route
// here, but the real "only Super Admin" authorization is the explicit
// role.shortCode check inside permanentlyDeleteCampus.
router.delete("/:id", requirePermission("campuses", "delete"), campusController.permanentlyDelete);

module.exports = router;
