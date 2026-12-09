import 'server-only';
import { prisma } from '@/lib/prisma';

// Not cached with 'use cache': the worker changes video status outside of
// Next.js, where cache tags can't be invalidated.

const videoSelect = {
  id: true,
  title: true,
  status: true,
  durationMs: true,
  width: true,
  height: true,
  fps: true,
  error: true,
  createdAt: true
} as const;

export function listVideos(uploaderId: number) {
  return prisma.video.findMany({
    where: { uploaderId },
    select: videoSelect,
    orderBy: { createdAt: 'desc' }
  });
}

// Bytes counted against the user's total upload quota (see upload-limits.ts).
export async function getStorageUsed(uploaderId: number) {
  const { _sum } = await prisma.video.aggregate({
    where: { uploaderId },
    _sum: { sizeBytes: true }
  });
  return Number(_sum.sizeBytes ?? 0);
}

export function getVideo(id: string, uploaderId: number) {
  return prisma.video.findFirst({
    where: { id, uploaderId },
    select: videoSelect
  });
}

export async function getSharedVideo(token: string) {
  const link = await prisma.shareLink.findUnique({
    where: { token },
    select: {
      expiresAt: true,
      revokedAt: true,
      video: { select: videoSelect }
    }
  });
  if (!link || link.revokedAt) return null;
  if (link.expiresAt && link.expiresAt < new Date()) return null;
  return link.video;
}

export function listShareLinks(videoId: string) {
  return prisma.shareLink.findMany({
    where: {
      videoId,
      revokedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }]
    },
    select: { id: true, token: true, createdAt: true, expiresAt: true },
    orderBy: { createdAt: 'desc' }
  });
}

export type VideoSummary = Awaited<ReturnType<typeof listVideos>>[number];
export type ShareLinkSummary = Awaited<ReturnType<typeof listShareLinks>>[number];
