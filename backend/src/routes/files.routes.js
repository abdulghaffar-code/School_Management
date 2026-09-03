const express = require("express");
const fileController = require("../controllers/file.controller");
const { authenticate } = require("../middleware/authenticate");
const { scopeCampus } = require("../middleware/scopeCampus");
const { upload } = require("../middleware/upload");
const { validate } = require("../middleware/validate");
const { uploadFileSchema } = require("../validators/file.validator");

const router = express.Router();

router.use(authenticate, scopeCampus);

router.post("/", upload.single("file"), validate(uploadFileSchema), fileController.uploadFile);
router.get("/:id/download", fileController.downloadFile);

module.exports = router;
