-- CreateEnum
CREATE TYPE "ClassSectionStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- AlterTable
ALTER TABLE "ClassSection" ADD COLUMN     "status" "ClassSectionStatus" NOT NULL DEFAULT 'ACTIVE';
