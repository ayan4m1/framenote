import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import type { CurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { enqueueDeleteMedia, enqueueProcessVideo } from '@/lib/queue';

// Videos the user may edit: their own uploads, and videos shared with a
// group they're in; admins may edit any video. Deleting a video and choosing
// its groups stay with the uploader.
export function editableBy(user: Pick<CurrentUser, 'id' | 'role'>) {
  if (user.role === 'ADMIN') {
    return {} satisfies Prisma.VideoWhereInput;
  }
  return {
    OR: [
      { uploaderId: user.id },
      { editorGroups: { some: { users: { some: { id: user.id } } } } }
    ]
  } satisfies Prisma.VideoWhereInput;
}

// Groups an uploader may share a video with: their own, or any for admins.
export function grantableGroupsWhere(user: CurrentUser) {
  return (
    user.role === 'ADMIN' ? {} : { users: { some: { id: user.id } } }
  ) satisfies Prisma.UserGroupWhereInput;
}

// Shared by the video page, the library's bulk actions and the admin videos
// page. Callers have already checked the session; every query is scoped to
// `uploaderId`, so ids the user doesn't own are ignored. A null `uploaderId`
// matches any uploader, for admin callers only.

export async function deleteVideos(uploaderId: number | null, ids: string[]) {
  const videos = await prisma.video.findMany({
    where: { id: { in: ids }, uploaderId: uploaderId ?? undefined },
    select: { id: true }
  });
  const owned = videos.map((v) => v.id);
  // Files live on the worker's volumes, so the worker removes them.
  // Annotations, pause points, time scaling, clips, tags and share links
  // cascade.
  for (const videoId of owned) {
    await enqueueDeleteMedia({ videoId });
  }
  await prisma.video.deleteMany({ where: { id: { in: owned } } });
  return owned.length;
}

export async function tagVideos(
  uploaderId: number,
  ids: string[],
  name: string
) {
  const videos = await prisma.video.findMany({
    where: { id: { in: ids }, uploaderId },
    select: { id: true }
  });
  const tag = await prisma.tag.upsert({
    where: { ownerId_name: { ownerId: uploaderId, name } },
    create: { ownerId: uploaderId, name },
    update: {},
    select: { id: true }
  });
  await prisma.videoTag.createMany({
    data: videos.map((v) => ({ videoId: v.id, tagId: tag.id })),
    skipDuplicates: true
  });
}

// A tag left on no videos is deleted, so the library's tag bar only shows
// tags that filter something.
export async function untagVideos(
  uploaderId: number,
  ids: string[],
  tagId: number
) {
  await prisma.$transaction([
    prisma.videoTag.deleteMany({
      where: {
        tagId,
        tag: { ownerId: uploaderId },
        videoId: { in: ids }
      }
    }),
    prisma.tag.deleteMany({
      where: { id: tagId, ownerId: uploaderId, videos: { none: {} } }
    })
  ]);
}

// Re-queues a FAILED video; the upload is kept on failure (processVideo.ts).
export async function retryProcessing(
  uploaderId: number | null,
  videoId: string
) {
  const { count } = await prisma.video.updateMany({
    where: {
      id: videoId,
      uploaderId: uploaderId ?? undefined,
      status: 'FAILED'
    },
    data: {
      status: 'PROCESSING',
      error: null,
      phase: null,
      progressPct: null,
      phaseStartedAt: null
    }
  });
  if (count) {
    await enqueueProcessVideo({ videoId });
  }
  return count > 0;
}
