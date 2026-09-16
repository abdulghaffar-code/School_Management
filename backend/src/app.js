const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const { env } = require("./config/env");
const { requestLogger } = require("./middleware/requestLogger");
const { errorHandler } = require("./middleware/errorHandler");
const routes = require("./routes");

const app = express();

app.use(
  cors({
    origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()),
    credentials: true,
  }),
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
app.use(requestLogger);

app.get("/health", (req, res) => {
  // RENDER_GIT_COMMIT (set by Render's build environment) makes it instantly
  // checkable whether a deploy actually picked up the latest pushed code —
  // a failed release-phase migration aborts the deploy and leaves the
  // previous build serving traffic, which once had us debugging "stale
  // backend" symptoms (bare 404s on brand-new routes) for an hour.
  res.status(200).json({ success: true, data: { status: "ok", version: process.env.RENDER_GIT_COMMIT ?? null } });
});

app.use("/api", routes);

// 404 for anything under /api that didn't match a route.
app.use("/api", (req, res) => {
  res.status(404).json({ success: false, error: { message: "Not found." } });
});

// Must be registered last — catches every error thrown or forwarded via next(err).
app.use(errorHandler);

module.exports = { app };
