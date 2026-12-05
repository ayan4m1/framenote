-- CreateTable
CREATE TABLE "VideoPausePoint" (
    "id" SERIAL NOT NULL,
    "videoId" TEXT NOT NULL,
    "atMs" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" INTEGER NOT NULL,

    CONSTRAINT "VideoPausePoint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VideoPausePoint_videoId_atMs_key" ON "VideoPausePoint"("videoId", "atMs");

-- AddForeignKey
ALTER TABLE "VideoPausePoint" ADD CONSTRAINT "VideoPausePoint_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoPausePoint" ADD CONSTRAINT "VideoPausePoint_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
