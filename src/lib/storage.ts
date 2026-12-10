// Shared by the Next.js app and the worker, so it must not import
// server-only or next/* modules (see src/lib/jobs.ts).
import type { Prisma, PrismaClient } from '@/generated/prisma/client';
import { maxUploadSize, maxUserUploadSize } from '@/lib/uploads';

type Db = PrismaClient | Prisma.TransactionClient;

// The user's limit groups override the env defaults; with several groups the
// largest override wins. _max skips groups that leave a limit null.
export async function uploadLimits(db: Db, userId: number) {
  const { _max } = await db.limitGroup.aggregate({
    where: { users: { some: { id: userId } } },
    _max: { maxUploadSize: true, maxTotalUploadSize: true }
  });
  return {
    perFile:
      _max.maxUploadSize === null
        ? maxUploadSize()
        : Number(_max.maxUploadSize),
    total:
      _max.maxTotalUploadSize === null
        ? maxUserUploadSize()
        : Number(_max.maxTotalUploadSize)
  };
}

// Bytes counted against the user's total quota: their uploads plus the clips
// rendered from them.
export async function storageUsed(db: Db, userId: number) {
  const [videos, clips] = await Promise.all([
    db.video.aggregate({
      where: { uploaderId: userId },
      _sum: { sizeBytes: true }
    }),
    db.videoClip.aggregate({
      where: { video: { uploaderId: userId } },
      _sum: { sizeBytes: true }
    })
  ]);
  return Number(videos._sum.sizeBytes ?? 0) + Number(clips._sum.sizeBytes ?? 0);
}

// Serializes quota checks per user: lock their row inside the transaction so
// concurrent uploads or clip renders can't both pass.
export async function lockUser(tx: Prisma.TransactionClient, userId: number) {
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId} FOR UPDATE`;
}
