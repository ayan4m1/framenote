import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { storageUsed } from '@/lib/storage';
import type { LibraryQuery, LibrarySort } from '@/lib/validation';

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
  phase: true,
  progressPct: true,
  phaseStartedAt: true,
  createdAt: true
} as const;

const librarySelect = {
  ...videoSelect,
  sizeBytes: true,
  tags: {
    select: { tag: { select: { id: true, name: true } } },
    orderBy: { tag: { name: 'asc' } }
  }
} as const satisfies Prisma.VideoSelect;

const LIBRARY_ORDER: Record<LibrarySort, Prisma.VideoOrderByWithRelationInput> =
  {
    newest: { createdAt: 'desc' },
    oldest: { createdAt: 'asc' },
    title: { title: 'asc' },
    duration: { durationMs: { sort: 'desc', nulls: 'last' } },
    size: { sizeBytes: 'desc' }
  };

const EMPTY_QUERY: LibraryQuery = { q: '', sort: 'newest', tag: [] };

// Title and annotation text search, status and tag filters (a video must
// have every selected tag).
export function listVideos(uploaderId: number, query = EMPTY_QUERY) {
  const contains = { contains: query.q, mode: 'insensitive' } as const;
  return prisma.video.findMany({
    where: {
      uploaderId,
      status: query.status,
      AND: query.tag.map((tagId) => ({ tags: { some: { tagId } } })),
      ...(query.q && {
        OR: [
          { title: contains },
          { videoAnnotations: { some: { note: contains } } }
        ]
      })
    },
    select: librarySelect,
    orderBy: [LIBRARY_ORDER[query.sort], { id: 'asc' }]
  });
}

export function countVideos(uploaderId: number) {
  return prisma.video.count({ where: { uploaderId } });
}

// Bytes counted against the user's total upload quota (see upload-limits.ts).
export function getStorageUsed(uploaderId: number) {
  return storageUsed(prisma, uploaderId);
}

export async function listVideoTags(videoId: string) {
  const rows = await prisma.videoTag.findMany({
    where: { videoId },
    select: { tag: { select: { id: true, name: true } } },
    orderBy: { tag: { name: 'asc' } }
  });
  return rows.map((row) => row.tag);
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
export type ShareLinkSummary = Awaited<
  ReturnType<typeof listShareLinks>
>[number];
