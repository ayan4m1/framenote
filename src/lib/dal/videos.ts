import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import type { CurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { storageUsed } from '@/lib/storage';
import type {
  AdminVideoQuery,
  LibraryQuery,
  LibrarySort
} from '@/lib/validation';
import { editableBy } from '@/lib/videos';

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

const EMPTY_QUERY: LibraryQuery = {
  view: 'mine',
  q: '',
  sort: 'newest',
  tag: []
};

// Title and annotation text search and the status filter.
function searchWhere(query: LibraryQuery) {
  const contains = { contains: query.q, mode: 'insensitive' } as const;
  return {
    status: query.status,
    ...(query.q && {
      OR: [
        { title: contains },
        { videoAnnotations: { some: { note: contains } } }
      ]
    })
  } satisfies Prisma.VideoWhereInput;
}

// The user's uploads, searched and filtered by tag (a video must have every
// selected tag).
export function listVideos(uploaderId: number, query = EMPTY_QUERY) {
  return prisma.video.findMany({
    where: {
      uploaderId,
      ...searchWhere(query),
      AND: query.tag.map((tagId) => ({ tags: { some: { tagId } } }))
    },
    select: librarySelect,
    orderBy: [LIBRARY_ORDER[query.sort], { id: 'asc' }]
  });
}

// Others' videos shared with the user's groups, by group. A video shared with
// several of them appears under each. Tags are the uploader's, so the tag
// filter doesn't apply.
export async function listSharedVideos(userId: number, query = EMPTY_QUERY) {
  const groups = await prisma.userGroup.findMany({
    where: { users: { some: { id: userId } } },
    select: {
      id: true,
      name: true,
      videos: {
        where: { uploaderId: { not: userId }, ...searchWhere(query) },
        select: {
          ...librarySelect,
          uploader: { select: { name: true, email: true } }
        },
        orderBy: [LIBRARY_ORDER[query.sort], { id: 'asc' }]
      }
    },
    orderBy: { name: 'asc' }
  });
  return groups.filter((group) => group.videos.length > 0);
}

export const ADMIN_VIDEOS_PAGE_SIZE = 50;

// Every user's uploads for the admin videos page, newest first, filtered by
// title, the uploader's name or email, and status.
export async function listAllVideos(query: AdminVideoQuery) {
  const contains = (term: string) =>
    ({ contains: term, mode: 'insensitive' }) as const;
  const where = {
    status: query.status,
    ...(query.q && { title: contains(query.q) }),
    ...(query.owner && {
      uploader: {
        OR: [{ email: contains(query.owner) }, { name: contains(query.owner) }]
      }
    })
  } satisfies Prisma.VideoWhereInput;

  const [videos, total] = await prisma.$transaction([
    prisma.video.findMany({
      where,
      select: {
        id: true,
        title: true,
        status: true,
        error: true,
        durationMs: true,
        sizeBytes: true,
        createdAt: true,
        uploader: { select: { email: true, name: true } }
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: (query.page - 1) * ADMIN_VIDEOS_PAGE_SIZE,
      take: ADMIN_VIDEOS_PAGE_SIZE
    }),
    prisma.video.count({ where })
  ]);
  return {
    videos: videos.map((video) => ({
      ...video,
      sizeBytes: Number(video.sizeBytes)
    })),
    total
  };
}

export function countSharedVideos(userId: number) {
  return prisma.video.count({
    where: {
      uploaderId: { not: userId },
      editorGroups: { some: { users: { some: { id: userId } } } }
    }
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

// The video if the user can edit it (see editableBy).
export function getVideo(id: string, user: CurrentUser) {
  return prisma.video.findFirst({
    where: { id, ...editableBy(user) },
    select: { ...videoSelect, uploaderId: true }
  });
}

export async function getSharedVideo(token: string) {
  const link = await prisma.shareLink.findUnique({
    where: { token },
    select: {
      allowComments: true,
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
  if (!link || link.revokedAt) {
    return null;
  }
  if (link.expiresAt && link.expiresAt < new Date()) {
    return null;
  }
  return {
    ...link.video,
    clip: link.clip,
    // Comments are only taken on whole-video links.
    allowComments: link.allowComments && !link.clip
  };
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
  expiresAt: true,
  allowComments: true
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
export type AdminVideoSummary = Awaited<
  ReturnType<typeof listAllVideos>
>['videos'][number];
export type ShareLinkSummary = Awaited<
  ReturnType<typeof listShareLinks>
>[number];
