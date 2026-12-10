import 'server-only';
import { prisma } from '@/lib/prisma';
import { storageUsed } from '@/lib/storage';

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
export function getStorageUsed(uploaderId: number) {
  return storageUsed(prisma, uploaderId);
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
      video: { select: videoSelect },
      clip: {
        select: {
          id: true,
          status: true,
          startMs: true,
          endMs: true,
          durationMs: true
        }
      }
    }
  });
  if (!link || link.revokedAt) return null;
  if (link.expiresAt && link.expiresAt < new Date()) return null;
  return { ...link.video, clip: link.clip };
}

// Links that still work; spread into a shareLink `where`.
export function activeShareLinkWhere() {
  return {
    revokedAt: null,
    OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }]
  };
}

export const shareLinkSelect = {
  id: true,
  token: true,
  createdAt: true,
  expiresAt: true
} as const;

// Links to the whole video; clip links are listed with their clip.
export function listShareLinks(videoId: string) {
  return prisma.shareLink.findMany({
    where: { videoId, clipId: null, ...activeShareLinkWhere() },
    select: shareLinkSelect,
    orderBy: { createdAt: 'desc' }
  });
}

export type VideoSummary = Awaited<ReturnType<typeof listVideos>>[number];
export type ShareLinkSummary = Awaited<ReturnType<typeof listShareLinks>>[number];
