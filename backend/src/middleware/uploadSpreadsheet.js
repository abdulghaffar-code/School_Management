const multer = require("multer");

// A dedicated multer instance for the bulk-import feature — kept separate
// from middleware/upload.js (document/photo uploads, pdf/png/jpeg/webp
// only) so that shared upload path stays untouched. Memory storage only:
// the workbook is parsed in-memory by exceljs and never persisted anywhere
// (no Cloudinary upload, no disk write — this file is scratch data for one
// request, not a document worth keeping).
const storage = multer.memoryStorage();

const ALLOWED_MIME_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
  "application/vnd.ms-excel", // legacy .xls, and how some browsers label .csv
  "text/csv",
]);

// A flat 10MB cap — generous for a spreadsheet of even several thousand
// rows, and independent of env.MAX_FILE_SIZE (that limit is sized for
// document/photo uploads via the Cloudinary path, a different concern).
const MAX_SPREADSHEET_SIZE = 10 * 1024 * 1024;

const uploadSpreadsheet = multer({
  storage,
  limits: { fileSize: MAX_SPREADSHEET_SIZE },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error("Unsupported file type. Please upload the .xlsx template file."));
    }
    cb(null, true);
  },
});

module.exports = { uploadSpreadsheet };
