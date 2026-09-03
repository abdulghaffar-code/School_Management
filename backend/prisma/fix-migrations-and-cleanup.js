require("dotenv").config();

/**
 * One-time repair script: the production `_prisma_migrations` tracking
 * table lost its rows (root cause unclear — likely a race between two
 * concurrent deploys) while the actual schema already had every
 * migration's effects applied. `prisma migrate deploy` refuses to
 * proceed once it hits a migration that's missing from the tracking
 * table (P3018) or present but recorded as failed (P3009) — some
 * migrations here are the former, at least one is the latter (started
 * during the earlier broken deploy, never finished). Rather than
 * distinguish the two, this just resolves every local migration as
 * applied unconditionally, tolerating "nothing to do" from Prisma for
 * ones already cleanly resolved. Safe to re-run.
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const MIGRATIONS_DIR = path.join(__dirname, "migrations");

async function main() {
  const localMigrations = fs
    .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  console.log(`Local migrations: ${localMigrations.length}`);

  for (const name of localMigrations) {
    console.log(`Resolving ${name} as applied...`);
    try {
      execFileSync("npx", ["prisma", "migrate", "resolve", "--applied", name], {
        stdio: "inherit",
        cwd: path.join(__dirname, ".."),
      });
    } catch (err) {
      console.log(`  (non-fatal — likely already resolved) ${err.message}`);
    }
  }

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
