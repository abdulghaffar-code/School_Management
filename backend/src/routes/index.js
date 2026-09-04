const express = require("express");

const router = express.Router();

router.use("/auth", require("./auth.routes"));
router.use("/users", require("./users.routes"));
router.use("/roles", require("./roles.routes"));
router.use("/campuses", require("./campuses.routes"));
router.use("/grades", require("./grades.routes"));
router.use("/subjects", require("./subjects.routes"));
router.use("/class-sections", require("./classSections.routes"));
router.use("/departments", require("./departments.routes"));
router.use("/teachers", require("./teachers.routes"));
router.use("/students", require("./students.routes"));
router.use("/bulk-import", require("./bulkImport.routes"));
router.use("/fees", require("./fees.routes"));
router.use("/expenses", require("./expenses.routes"));
router.use("/salaries", require("./salaries.routes"));
router.use("/attendance", require("./attendance.routes"));
router.use("/timetable", require("./timetable.routes"));
router.use("/holidays", require("./holidays.routes"));
router.use("/messaging", require("./messaging.routes"));
router.use("/files", require("./files.routes"));
router.use("/dashboard", require("./dashboard.routes"));
router.use("/reports", require("./reports.routes"));

module.exports = router;
