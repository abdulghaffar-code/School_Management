const express = require("express");
const classSectionController = require("../controllers/classSection.controller");
const { authenticate } = require("../middleware/authenticate");
const { requirePermission } = require("../middleware/authorize");
const { scopeCampus } = require("../middleware/scopeCampus");
const { validate } = require("../middleware/validate");
const {
  createClassSectionSchema,
  updateClassSectionSchema,
  reorderClassSectionsSchema,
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
// Drag-and-drop ordering — registered before "/:id" so "reorder" isn't
// treated as an id. Edit-level permission: reordering reshuffles every
// picker but creates/deletes nothing.
router.post(
  "/reorder",
  requirePermission("students", "edit"),
  requirePermission("students.classSections", "edit"),
  validate(reorderClassSectionsSchema),
  classSectionController.reorder,
);
router.delete("/:id", requirePermission("students", "delete"), requirePermission("students.classSections", "delete"), classSectionController.remove);
router.patch(
  "/:id/archive",
  requirePermission("students", "delete"),
  requirePermission("students.classSections", "delete"),
  classSectionController.archive,
);

module.exports = router;
