-- AlterTable
ALTER TABLE "UserGroup" ADD COLUMN     "ownerId" INTEGER;

-- CreateIndex
CREATE INDEX "UserGroup_ownerId_idx" ON "UserGroup"("ownerId");

-- AddForeignKey
ALTER TABLE "UserGroup" ADD CONSTRAINT "UserGroup_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

