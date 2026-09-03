-- AlterTable
ALTER TABLE "PermissionModule" ADD COLUMN     "parentModuleKey" TEXT;

-- AddForeignKey
ALTER TABLE "PermissionModule" ADD CONSTRAINT "PermissionModule_parentModuleKey_fkey" FOREIGN KEY ("parentModuleKey") REFERENCES "PermissionModule"("key") ON DELETE SET NULL ON UPDATE CASCADE;

