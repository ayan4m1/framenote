-- CreateTable
CREATE TABLE "_UserGroupToVideo" (
    "A" INTEGER NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_UserGroupToVideo_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_UserGroupToVideo_B_index" ON "_UserGroupToVideo"("B");

-- AddForeignKey
ALTER TABLE "_UserGroupToVideo" ADD CONSTRAINT "_UserGroupToVideo_A_fkey" FOREIGN KEY ("A") REFERENCES "UserGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_UserGroupToVideo" ADD CONSTRAINT "_UserGroupToVideo_B_fkey" FOREIGN KEY ("B") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

