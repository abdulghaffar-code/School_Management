const express = require("express");
const classSectionController = require("../controllers/classSection.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const {
  createClassSectionSchema,
  updateClassSectionSchema,
  listClassSectionsQuerySchema,
} = require("../validators/classSection.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

router.get(
  "/",
  requirePermission("students", "view"),
  requirePermission("students.classSections", "view"),
  validate(listClassSectionsQuerySchema, "query"),
  classSectionController.list,
);
router.get("/:id", requirePermission("students", "view"), requirePermission("students.classSections", "view"), classSectionController.getOne);
router.post(
  "/",
  requirePermission("students", "create"),
  requirePermission("students.classSections", "create"),
  validate(createClassSectionSchema),
  classSectionController.create,
);
router.patch(
  "/:id",
  requirePermission("students", "edit"),
  requirePermission("students.classSections", "edit"),
  validate(updateClassSectionSchema),
  classSectionController.update,
);
router.delete("/:id", requirePermission("students", "delete"), requirePermission("students.classSections", "delete"), classSectionController.remove);
router.patch(
  "/:id/archive",
  requirePermission("students", "delete"),
  requirePermission("students.classSections", "delete"),
  classSectionController.archive,
);

module.exports = router;
