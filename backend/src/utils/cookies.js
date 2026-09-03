const { env } = require("../config/env");
const { parseDurationToMs } = require("./tokens");

/**
 * Auth tokens live in httpOnly cookies, never in a JS-readable place
 * (localStorage, a plain cookie, or the JSON response body) — a script
 * running on the page (e.g. via XSS) can't read or exfiltrate either
 * token. `secure` is limited to production because local dev runs over
 * plain http://localhost.
 *
 * `sameSite` differs by environment because the frontend and backend are
 * deployed to two different domains in production (e.g. a Vercel app
 * calling a Railway/Render API) but share one origin in dev (both on
 * localhost):
 *   - dev: "lax" — same-site, and the strictest setting that still works;
 *     also the CSRF mitigation in this mode (browser withholds the cookie
 *     on a cross-site state-changing request, no separate CSRF-token
 *     scheme needed).
 *   - production: "none" — required for the browser to attach the cookie
 *     to the frontend's cross-origin `fetch(..., { credentials: "include" })`
 *     calls at all; browsers mandate `Secure` alongside `SameSite=None`
 *     (already true here, since `secure` is already production-only), so
 *     this is safe. CSRF protection in production instead relies on
 *     `CORS_ORIGIN` (app.js) only ever allowlisting the real frontend
 *     origin — a third-party site can't get a browser to attach these
 *     cookies to *its* cross-origin requests just because SameSite=None
 *     permits the cookie on legitimate ones from the allowlisted origin.
 *
 * accessToken is scoped to path "/api" — every API call needs it.
 * refreshToken is scoped tighter, to "/api/auth" — only /auth/refresh and
 * /auth/logout ever read it, so the browser simply never sends it
 * anywhere else (defense in depth: a compromised non-auth endpoint's
 * response can't expose a header that isn't even present on that request).
 */
function setAuthCookies(res, { accessToken, refreshToken }) {
  const base = {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: env.NODE_ENV === "production" ? "none" : "lax",
  };
  res.cookie("accessToken", accessToken, { ...base, path: "/api", maxAge: parseDurationToMs(env.JWT_ACCESS_EXPIRES_IN) });
  res.cookie("refreshToken", refreshToken, { ...base, path: "/api/auth", maxAge: parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN) });
}

/** Clearing a cookie must repeat the same `path` it was set with — the
 * browser matches cookies by name+path+domain, so an unscoped clearCookie
 * call silently no-ops against a cookie set on a narrower path. */
function clearAuthCookies(res) {
  res.clearCookie("accessToken", { path: "/api" });
  res.clearCookie("refreshToken", { path: "/api/auth" });
}

module.exports = { setAuthCookies, clearAuthCookies };
