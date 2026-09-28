const { Server } = require("socket.io");
const { env } = require("../config/env");
const { verifyAccessToken } = require("../utils/tokens");
const { bus } = require("./bus");

// Events fired in a tight burst (e.g. marking attendance for a whole class
// is one write per student) are collapsed into a single broadcast instead
// of one per row — clients only need to know "go refetch", not how many
// individual writes triggered it.
const DEBOUNCE_MS = 250;

/** Minimal cookie-header parser — just enough to pull one named cookie out
 * without pulling in the `cookie` package for a single-line job. */
function readCookie(cookieHeader, name) {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

function attachRealtime(httpServer) {
  const io = new Server(httpServer, {
    // Under /api so the browser's path-scoped `accessToken` cookie (see
    // utils/cookies.js) is actually attached to the handshake request —
    // Socket.IO's default path of /socket.io/ falls outside that scope.
    path: "/api/socket.io",
    // Vercel's proxy normalizes a trailing slash (308-redirects
    // /api/socket.io/?... to /api/socket.io?...), so the handshake can
    // reach the backend WITHOUT the trailing slash engine.io adds to its
    // default path — which would 404 every polling request. Accept both
    // forms so socket.io works through the same-origin /api rewrite.
    addTrailingSlash: false,
    cors: {
      origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()),
      credentials: true,
    },
  });

  // Same trust boundary as every REST route: a valid, unexpired access
  // token. Doesn't hit the DB (no tokenVersion/active-status check, unlike
  // middleware/authenticate.js) — broadcasts here carry no row data, just
  // "model X changed", so the cost of a stale-but-signature-valid token
  // slipping through briefly is negligible and not worth a DB round trip
  // on every connect/reconnect.
  io.use((socket, next) => {
    const token = readCookie(socket.handshake.headers.cookie, "accessToken");
    if (!token) return next(new Error("unauthorized"));
    try {
      verifyAccessToken(token);
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  let pending = false;
  const flush = () => {
    pending = false;
    io.emit("data:changed");
  };
  bus.on("data:changed", () => {
    if (pending) return;
    pending = true;
    setTimeout(flush, DEBOUNCE_MS);
  });

  return io;
}

module.exports = { attachRealtime };
