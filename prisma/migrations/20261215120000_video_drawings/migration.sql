-- CreateTable
CREATE TABLE "VideoDrawing" (
    "id" SERIAL NOT NULL,
    "videoId" TEXT NOT NULL,
    "startMs" INTEGER NOT NULL,
    "endMs" INTEGER,
    "color" TEXT NOT NULL DEFAULT '#1e40af',
    "path" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" INTEGER NOT NULL,

    CONSTRAINT "VideoDrawing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VideoDrawing_videoId_startMs_idx" ON "VideoDrawing"("videoId", "startMs");

-- AddForeignKey
ALTER TABLE "VideoDrawing" ADD CONSTRAINT "VideoDrawing_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoDrawing" ADD CONSTRAINT "VideoDrawing_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
