-- CreateTable
CREATE TABLE "VideoTimeRescale" (
    "id" SERIAL NOT NULL,
    "videoId" TEXT NOT NULL,
    "startMs" INTEGER NOT NULL,
    "endMs" INTEGER NOT NULL,
    "factor" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" INTEGER NOT NULL,

    CONSTRAINT "VideoTimeRescale_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VideoTimeRescale_videoId_startMs_idx" ON "VideoTimeRescale"("videoId", "startMs");

-- AddForeignKey
ALTER TABLE "VideoTimeRescale" ADD CONSTRAINT "VideoTimeRescale_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoTimeRescale" ADD CONSTRAINT "VideoTimeRescale_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
