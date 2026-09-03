const { AppError } = require("../utils/appError");

/**
 * Minimal in-memory fixed-window rate limiter, applied to auth routes
 * (login, recover, verify-otp, reset-password) per PROJECT_RULES.md §26
 * ("rate limiting is considered for sensitive endpoints"). Keyed by IP —
 * adequate for a single-process deployment; swap for a Redis-backed
 * limiter (e.g. rate-limiter-flexible) before running multiple instances
 * behind a load balancer, since this in-memory Map is per-process.
 */
function rateLimiter({ windowMs = 15 * 60_000, max = 10 } = {}) {
  const hits = new Map(); // ip -> { count, resetAt }

  return function rateLimiterMiddleware(req, res, next) {
    const key = req.ip || "unknown";
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || entry.resetAt < now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= max) {
      throw new AppError(429, "Too many attempts. Please try again later.");
    }

    entry.count += 1;
    next();
  };
}

module.exports = { rateLimiter };
