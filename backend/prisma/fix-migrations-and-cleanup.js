require("dotenv").config();

/**
 * One-time repair script: the production `_prisma_migrations` tracking
 * table lost its rows (root cause unclear — likely a race between two
 * concurrent deploys) while the actual schema already had every
 * migration's effects applied. `prisma migrate deploy` refuses to
 * proceed once it hits a migration whose objects already exist but
 * aren't recorded (P3018), so each such migration needs an explicit
 * `prisma migrate resolve --applied` first.
 *
 * This script diffs the local migrations/ folder against whatever rows
 * DO exist in `_prisma_migrations`, resolves only what's missing, then
 * runs `prisma migrate deploy` (a no-op once everything is resolved)
 * and finally the data cleanup script. Safe to re-run.
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { prisma } = require("../src/config/prisma");

const MIGRATIONS_DIR = path.join(__dirname, "migrations");

async function main() {
  const localMigrations = fs
    .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  console.log(`Local migrations: ${localMigrations.length}`);

  let appliedRows;
  try {
    appliedRows = await prisma.$queryRawUnsafe(
      `SELECT migration_name FROM "_prisma_migrations"`
    );
  } catch (err) {
    console.log("Could not read _prisma_migrations (table may not exist yet):", err.message);
    appliedRows = [];
  }
  const appliedNames = new Set(appliedRows.map((r) => r.migration_name));
  console.log(`Recorded as applied: ${appliedNames.size}`);

  const missing = localMigrations.filter((name) => !appliedNames.has(name));
  console.log(`Missing from tracking table: ${missing.length} -> ${missing.join(", ") || "(none)"}`);

  for (const name of missing) {
    console.log(`Resolving ${name} as applied...`);
    execFileSync("npx", ["prisma", "migrate", "resolve", "--applied", name], {
      stdio: "inherit",
      cwd: path.join(__dirname, ".."),
    });
  }

  await prisma.$disconnect();

  console.log("Running prisma migrate deploy (should be a no-op now)...");
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    cwd: path.join(__dirname, ".."),
  });

  console.log("Running data cleanup...");
  execFileSync("node", ["prisma/cleanup-data.js"], {
    stdio: "inherit",
    cwd: path.join(__dirname, ".."),
  });

  console.log("fix-migrations-and-cleanup complete.");
}

main().catch((err) => {
  console.error("fix-migrations-and-cleanup failed:", err);
  process.exit(1);
});
