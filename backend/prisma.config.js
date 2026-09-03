require("dotenv").config();
const { defineConfig, env } = require("prisma/config");

// Prisma 7 moved the Migrate/Studio/seed connection URL out of
// schema.prisma's datasource block and into this dedicated config file.
// The runtime PrismaClient (src/config/prisma.js) is configured
// separately via a driver adapter, since v7 no longer reads
// DATABASE_URL implicitly at runtime either.
// Neon gives you two connection strings: a pooled one (routed through
// PgBouncer, meant for the app's normal request traffic — that's
// DATABASE_URL, used at runtime by src/config/prisma.js) and a direct one
// (straight to Postgres, no pooler in front). Schema migrations run DDL and
// hold advisory locks, which don't play well through a transaction-mode
// pooler, so migrate/studio/seed use DIRECT_URL here when it's set. Against
// a plain local Postgres (no pooler involved) DIRECT_URL is simply absent
// and this falls back to DATABASE_URL, so nothing changes for local dev.
module.exports = defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DIRECT_URL || env("DATABASE_URL"),
  },
  migrations: {
    seed: "node prisma/seed.js",
  },
});
