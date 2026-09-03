const multer = require("multer");
const { env } = require("../config/env");

// Memory storage, not disk: the file is held as a Buffer on req.file.buffer
// just long enough to stream to Cloudinary (see file.service.js). Vercel's
// filesystem is ephemeral/read-only across invocations, so nothing here is
// ever written to disk.
const storage = multer.memoryStorage();

// Whitelisted MIME types only — arbitrary executables/scripts are rejected
// outright rather than relying on the client-declared filename extension.
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const upload = multer({
  storage,
  limits: { fileSize: env.MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error("Unsupported file type. Only PDF, PNG, JPEG, and WEBP are allowed."));
    }
    cb(null, true);
  },
});

module.exports = { upload };
