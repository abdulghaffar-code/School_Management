const { redactSensitive } = require("./errorHandler");

/**
 * Minimal structured request logger. Never logs the request body verbatim
 * (redacts password/token/OTP fields) or any Authorization header, per
 * PROJECT_RULES.md §21/§22 (never log passwords, tokens, or secrets).
 */
function requestLogger(req, res, next) {
  const startedAt = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - startedAt;
    console.log(
      JSON.stringify({
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs,
        userId: req.user?.id ?? null,
      }),
    );
  });
  next();
}

module.exports = { requestLogger };
