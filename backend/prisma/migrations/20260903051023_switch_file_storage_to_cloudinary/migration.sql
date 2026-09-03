-- DropIndex
DROP INDEX "File_storedFileName_key";

-- AlterTable
ALTER TABLE "File" DROP COLUMN "storedFileName",
ADD COLUMN     "cloudinaryFormat" TEXT NOT NULL,
ADD COLUMN     "cloudinaryPublicId" TEXT NOT NULL,
ADD COLUMN     "cloudinaryResourceType" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "File_cloudinaryPublicId_key" ON "File"("cloudinaryPublicId");

