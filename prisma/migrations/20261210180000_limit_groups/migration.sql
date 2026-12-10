-- CreateTable
CREATE TABLE "LimitGroup" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "maxUploadSize" BIGINT,
    "maxTotalUploadSize" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LimitGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_LimitGroupToUser" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_LimitGroupToUser_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "LimitGroup_name_key" ON "LimitGroup"("name");

-- CreateIndex
CREATE INDEX "_LimitGroupToUser_B_index" ON "_LimitGroupToUser"("B");

-- AddForeignKey
ALTER TABLE "_LimitGroupToUser" ADD CONSTRAINT "_LimitGroupToUser_A_fkey" FOREIGN KEY ("A") REFERENCES "LimitGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_LimitGroupToUser" ADD CONSTRAINT "_LimitGroupToUser_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every existing user group was a limit group, so move them all (with their
-- members) to LimitGroup and empty UserGroup. Deleting cascades the old
-- memberships and video shares.
INSERT INTO "LimitGroup" ("id", "name", "maxUploadSize", "maxTotalUploadSize", "createdAt")
SELECT "id", "name", "maxUploadSize", "maxTotalUploadSize", "createdAt"
FROM "UserGroup";

INSERT INTO "_LimitGroupToUser" ("A", "B")
SELECT "B", "A"
FROM "_UserToUserGroup";

SELECT setval(
    pg_get_serial_sequence('"LimitGroup"', 'id'),
    COALESCE((SELECT MAX("id") FROM "LimitGroup"), 0) + 1,
    false
);

DELETE FROM "UserGroup";

-- AlterTable
ALTER TABLE "UserGroup" DROP COLUMN "maxTotalUploadSize",
DROP COLUMN "maxUploadSize";
