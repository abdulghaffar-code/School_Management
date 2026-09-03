const { env } = require("../config/env");

const SENSITIVE_BODY_KEYS = new Set(["password", "newPassword", "otp", "refreshToken", "accessToken", "passwordHash"]);

function redactSensitive(body) {
  if (!body || typeof body !== "object") return body;
  const clone = { ...body };
  for (const key of Object.keys(clone)) {
    if (SENSITIVE_BODY_KEYS.has(key)) clone[key] = "[redacted]";
  }
  return clone;
}

/**
 * Central error formatter — must be registered last, after every route.
 * Known errors (AppError) return their own safe status/message. Anything
 * else is logged in full server-side (for developers) but the client only
 * ever sees a generic message in production, per PROJECT_RULES.md §21
 * (never expose stack traces, internal details, or sensitive data).
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err && err.isAppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: { message: err.message, details: err.details },
    });
  }

  // Prisma known-error codes worth translating to a clean 4xx instead of a 500.
  if (err && err.code === "P2002") {
    return res.status(409).json({
      success: false,
      error: { message: "A record with this value already exists.", details: err.meta },
    });
  }
  if (err && err.code === "P2025") {
    return res.status(404).json({ success: false, error: { message: "The requested resource was not found." } });
  }

  // Multer file-upload errors (size limit exceeded, or fileFilter's
  // rejection) — both surface as plain/MulterError instances, not AppError.
  if (err && (err.name === "MulterError" || /Unsupported file type/.test(err.message || ""))) {
    return res.status(400).json({ success: false, error: { message: err.message } });
  }

  console.error("Unhandled error:", {
    method: req.method,
    path: req.originalUrl,
    body: redactSensitive(req.body),
    error: err,
  });

  const message = env.NODE_ENV === "production" ? "Something went wrong. Please try again." : err.message;
  return res.status(500).json({ success: false, error: { message } });
}

module.exports = { errorHandler, redactSensitive };
