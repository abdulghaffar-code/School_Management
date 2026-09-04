require("dotenv").config();

/**
 * One-off: removes the single "PROD TEST Grade 88" row created while
 * live-verifying the bulk-import feature (see bulkImport.service.js) —
 * there's no DELETE endpoint for Grade in the app, so this is a direct
 * cleanup instead. Safe to re-run: no-ops if the row is already gone.
 */
const { prisma } = require("../src/config/prisma");

async function main() {
  const grade = await prisma.grade.findFirst({ where: { name: "PROD TEST Grade 88" } });
  if (!grade) {
    console.log("Nothing to clean up — grade not found.");
    return;
  }
  await prisma.classSection.deleteMany({ where: { gradeId: grade.id } });
  await prisma.grade.delete({ where: { id: grade.id } });
  console.log(`Deleted grade "${grade.name}" (${grade.id}).`);
}

main()
  .catch((err) => {
    console.error("Cleanup failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
