-- CreateEnum
CREATE TYPE "PeriodSlotDefDay" AS ENUM ('ALL_DAYS', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- DropIndex
DROP INDEX "PeriodSlotDef_versionId_label_key";

-- AlterTable
ALTER TABLE "PeriodSlotDef" ADD COLUMN     "dayOfWeek" "PeriodSlotDefDay" NOT NULL DEFAULT 'ALL_DAYS';

-- CreateIndex
CREATE UNIQUE INDEX "PeriodSlotDef_versionId_dayOfWeek_label_key" ON "PeriodSlotDef"("versionId", "dayOfWeek", "label");
