'use server';

import { randomBytes } from 'node:crypto';
import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import type { ActionResult } from '@/lib/action-result';
import { requireUser } from '@/lib/auth';
import {
  readDrawingForm,
  removeDrawingFile,
  writeDrawing
} from '@/lib/drawings';
import { prisma } from '@/lib/prisma';
import { enqueueDeleteMedia, enqueueRenderClip } from '@/lib/queue';
import { storageUsed, uploadLimits } from '@/lib/storage';
import {
  annotationInput,
  clipInput,
  annotationPatch,
  commentBody,
  commentInput,
  groupId,
  pausePointMs,
  shareLinkExpiry,
  type ShareLinkExpiry,
  tagId,
  tagName,
  timeRescaleInput,
  videoTitle
} from '@/lib/validation';
import {
  deleteVideos,
  editableBy,
  grantableGroupsWhere,
  retryProcessing as requeue,
  tagVideos,
  untagVideos
} from '@/lib/videos';

// Server actions are reachable by direct POST, so every one re-checks the
// session and that the caller can edit the video: they uploaded it, it's
// shared with one of their groups, or they're an admin. Quotas and tags
// belong to the uploader.
async function authorize(videoId: string) {
  const user = await requireUser();
  const video = await prisma.video.findFirst({
    where: { id: videoId, ...editableBy(user) },
    select: { uploaderId: true }
  });
  return video ? { user, uploaderId: video.uploaderId } : null;
}

const notFound: ActionResult = { ok: false, error: 'Video not found.' };

function invalid(error: { issues: { message: string }[] }): ActionResult {
  return { ok: false, error: error.issues[0]?.message ?? 'Invalid input.' };
}

export async function renameVideo(
  videoId: string,
  title: unknown
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  const parsed = videoTitle.safeParse(title);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  await prisma.video.update({
    where: { id: videoId },
    data: { title: parsed.data }
  });
  refresh();
  return { ok: true };
}

export async function createAnnotation(
  videoId: string,
  input: unknown
): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  const { user } = access;
  const parsed = annotationInput.safeParse(input);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  await prisma.videoAnnotation.create({
    data: { ...parsed.data, videoId, createdById: user.id }
  });
  refresh();
  return { ok: true };
}

export async function updateAnnotation(
  videoId: string,
  id: number,
  patch: unknown
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  const parsed = annotationPatch.safeParse(patch);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  const { count } = await prisma.videoAnnotation.updateMany({
    where: { id, videoId },
    data: parsed.data
  });
  refresh();
  return count ? { ok: true } : { ok: false, error: 'Annotation not found.' };
}

export async function deleteAnnotation(
  videoId: string,
  id: number
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  await prisma.videoAnnotation.deleteMany({ where: { id, videoId } });
  refresh();
  return { ok: true };
}

// Drawings arrive as FormData (see readDrawingForm). The web app writes their
// PNGs itself, so it also removes them.
export async function createDrawing(
  videoId: string,
  formData: FormData
): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  const { user } = access;
  const form = await readDrawingForm(formData);
  if (!form.ok) {
    return { ok: false, error: form.error };
  }

  const path = await writeDrawing(videoId, form.bytes);
  try {
    await prisma.videoDrawing.create({
      data: { ...form.input, path, videoId, createdById: user.id }
    });
  } catch (error) {
    await removeDrawingFile(path);
    throw error;
  }
  refresh();
  return { ok: true };
}

// Every save writes a new file, since Caddy serves media as immutable.
export async function updateDrawing(
  videoId: string,
  id: number,
  formData: FormData
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  const form = await readDrawingForm(formData);
  if (!form.ok) {
    return { ok: false, error: form.error };
  }
  const existing = await prisma.videoDrawing.findFirst({
    where: { id, videoId },
    select: { path: true }
  });
  if (!existing) {
    return { ok: false, error: 'Drawing not found.' };
  }

  // Matching the old path too means a concurrent save or delete makes this
  // one miss, rather than orphaning a file.
  const path = await writeDrawing(videoId, form.bytes);
  const { count } = await prisma.videoDrawing
    .updateMany({
      where: { id, videoId, path: existing.path },
      data: { ...form.input, path }
    })
    .catch(async (error) => {
      await removeDrawingFile(path);
      throw error;
    });
  await removeDrawingFile(count ? existing.path : path);
  refresh();
  return count
    ? { ok: true }
    : {
        ok: false,
        error: 'The drawing was changed or deleted in the meantime. Try again.'
      };
}

export async function deleteDrawing(
  videoId: string,
  id: number
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  const drawing = await prisma.videoDrawing.findFirst({
    where: { id, videoId },
    select: { path: true }
  });
  if (drawing) {
    await prisma.videoDrawing.deleteMany({ where: { id, videoId } });
    await removeDrawingFile(drawing.path);
  }
  refresh();
  return { ok: true };
}

export async function createPausePoint(
  videoId: string,
  atMs: unknown
): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  const { user } = access;
  const parsed = pausePointMs.safeParse(atMs);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  const video = await prisma.video.findUnique({
    where: { id: videoId },
    select: { durationMs: true }
  });
  if (video?.durationMs != null && parsed.data > video.durationMs) {
    return { ok: false, error: 'Pause point is past the end of the video.' };
  }

  // A pause point already at this time is fine; there's nothing to add.
  await prisma.videoPausePoint.createMany({
    data: [{ videoId, atMs: parsed.data, createdById: user.id }],
    skipDuplicates: true
  });
  refresh();
  return { ok: true };
}

export async function movePausePoint(
  videoId: string,
  id: number,
  atMs: unknown
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  const parsed = pausePointMs.safeParse(atMs);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  const video = await prisma.video.findUnique({
    where: { id: videoId },
    select: { durationMs: true }
  });
  if (video?.durationMs != null && parsed.data > video.durationMs) {
    return { ok: false, error: 'Pause point is past the end of the video.' };
  }

  // Dropped onto another pause point: the two merge into that one.
  const count = await prisma.$transaction(async (tx) => {
    const where = { id, videoId };
    const existing = await tx.videoPausePoint.findFirst({
      where: { videoId, atMs: parsed.data, id: { not: id } },
      select: { id: true }
    });
    const result = existing
      ? await tx.videoPausePoint.deleteMany({ where })
      : await tx.videoPausePoint.updateMany({
          where,
          data: { atMs: parsed.data }
        });
    return result.count;
  });
  refresh();
  return count ? { ok: true } : { ok: false, error: 'Pause point not found.' };
}

export async function deletePausePoint(
  videoId: string,
  id: number
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  await prisma.videoPausePoint.deleteMany({ where: { id, videoId } });
  refresh();
  return { ok: true };
}

export async function createTimeRescale(
  videoId: string,
  input: unknown
): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  const { user } = access;
  const parsed = timeRescaleInput.safeParse(input);
  if (!parsed.success) {
    return invalid(parsed.error);
  }
  const { startMs, endMs, factor } = parsed.data;

  const video = await prisma.video.findUnique({
    where: { id: videoId },
    select: { durationMs: true }
  });
  if (video?.durationMs != null && endMs > video.durationMs) {
    return { ok: false, error: 'Time scaling runs past the end of the video.' };
  }

  // One rate at a time: ranges may touch but not overlap.
  const overlap = await prisma.videoTimeRescale.findFirst({
    where: { videoId, startMs: { lt: endMs }, endMs: { gt: startMs } },
    select: { id: true }
  });
  if (overlap) {
    return { ok: false, error: 'Overlaps another time scaling range.' };
  }

  await prisma.videoTimeRescale.create({
    data: { videoId, startMs, endMs, factor, createdById: user.id }
  });
  refresh();
  return { ok: true };
}

export async function deleteTimeRescale(
  videoId: string,
  id: number
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  await prisma.videoTimeRescale.deleteMany({ where: { id, videoId } });
  refresh();
  return { ok: true };
}

const EXPIRY_DAYS: Record<ShareLinkExpiry, number | null> = {
  never: null,
  '1d': 1,
  '7d': 7,
  '30d': 30
};

// Shares the whole video, or only clipId's clip.
async function createLink(
  videoId: string,
  clipId: string | null,
  expiry: unknown,
  allowComments = false
): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  const { user } = access;
  const parsed = shareLinkExpiry.safeParse(expiry);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  if (clipId !== null) {
    const clip = await prisma.videoClip.findFirst({
      where: { id: clipId, videoId },
      select: { id: true }
    });
    if (!clip) {
      return { ok: false, error: 'Clip not found.' };
    }
  }

  const days = EXPIRY_DAYS[parsed.data];
  await prisma.shareLink.create({
    data: {
      token: randomBytes(24).toString('base64url'),
      videoId,
      clipId,
      createdById: user.id,
      allowComments,
      expiresAt: days ? new Date(Date.now() + days * 86_400_000) : null
    }
  });
  refresh();
  return { ok: true };
}

export async function createShareLink(
  videoId: string,
  expiry: unknown,
  allowComments: unknown
): Promise<ActionResult> {
  return createLink(videoId, null, expiry, allowComments === true);
}

export async function createClipShareLink(
  videoId: string,
  clipId: string,
  expiry: unknown
): Promise<ActionResult> {
  return createLink(videoId, clipId, expiry);
}

export async function revokeShareLink(
  videoId: string,
  id: number
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  await prisma.shareLink.updateMany({
    where: { id, videoId, revokedAt: null },
    data: { revokedAt: new Date() }
  });
  refresh();
  return { ok: true };
}

export async function createClip(
  videoId: string,
  input: unknown
): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  const { user } = access;
  const parsed = clipInput.safeParse(input);
  if (!parsed.success) {
    return invalid(parsed.error);
  }
  const { startMs, endMs, options } = parsed.data;

  const video = await prisma.video.findUnique({
    where: { id: videoId },
    select: { status: true, durationMs: true }
  });
  if (video?.status !== 'READY') {
    return { ok: false, error: 'The video is still processing.' };
  }
  if (video.durationMs != null && endMs > video.durationMs) {
    return { ok: false, error: 'The clip runs past the end of the video.' };
  }

  // Clips count against their creator's quota. The clip's size is only known
  // once rendered, when the worker checks it against the per-file and total
  // limits; this just refuses when there's no room at all.
  const [used, { total }] = await Promise.all([
    storageUsed(prisma, user.id),
    uploadLimits(prisma, user.id)
  ]);
  if (used >= total) {
    return {
      ok: false,
      error: 'Your storage is full. Delete some videos or clips first.'
    };
  }

  const clip = await prisma.videoClip.create({
    data: { videoId, startMs, endMs, options, createdById: user.id },
    select: { id: true }
  });
  await enqueueRenderClip({ clipId: clip.id });
  refresh();
  return { ok: true };
}

export async function deleteClip(
  videoId: string,
  clipId: string
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  // The clip's share links cascade.
  const { count } = await prisma.videoClip.deleteMany({
    where: { id: clipId, videoId }
  });
  if (count) {
    await enqueueDeleteMedia({ videoId, clipId });
  }
  refresh();
  return { ok: true };
}

export async function deleteVideo(videoId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!(await deleteVideos(user.id, [videoId]))) {
    return notFound;
  }
  redirect('/');
}

export async function retryProcessing(videoId: string): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  if (!(await requeue(access.uploaderId, videoId))) {
    return { ok: false, error: 'Only failed videos can be retried.' };
  }
  refresh();
  return { ok: true };
}

export async function addTag(
  videoId: string,
  name: unknown
): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  const parsed = tagName.safeParse(name);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  // Tags organize the uploader's library, so editors use the uploader's.
  await tagVideos(access.uploaderId, [videoId], parsed.data);
  refresh();
  return { ok: true };
}

export async function removeTag(
  videoId: string,
  tag: unknown
): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  const parsed = tagId.safeParse(tag);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  await untagVideos(access.uploaderId, [videoId], parsed.data);
  refresh();
  return { ok: true };
}

// Only the uploader chooses which groups can edit. A group can be granted
// when the uploader is in it (any group for admins); revoking always works.
export async function setEditorGroup(
  videoId: string,
  group: unknown,
  granted: boolean
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = groupId.safeParse(group);
  if (!parsed.success) {
    return invalid(parsed.error);
  }
  const video = await prisma.video.findFirst({
    where: { id: videoId, uploaderId: user.id },
    select: { id: true }
  });
  if (!video) {
    return notFound;
  }

  if (granted) {
    const allowed = await prisma.userGroup.findFirst({
      where: { id: parsed.data, ...grantableGroupsWhere(user) },
      select: { id: true }
    });
    if (!allowed) {
      return { ok: false, error: 'Group not found.' };
    }
  }

  const ref = { id: parsed.data };
  await prisma.video.update({
    where: { id: videoId },
    data: {
      editorGroups: granted ? { connect: ref } : { disconnect: ref }
    }
  });
  refresh();
  return { ok: true };
}

export async function createComment(
  videoId: string,
  input: unknown
): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  const { user } = access;
  const parsed = commentInput.safeParse(input);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  await prisma.videoComment.create({
    data: {
      ...parsed.data,
      videoId,
      authorId: user.id,
      authorName: user.name ?? user.email
    }
  });
  refresh();
  return { ok: true };
}

export async function replyToComment(
  videoId: string,
  parentId: number,
  body: unknown
): Promise<ActionResult> {
  const access = await authorize(videoId);
  if (!access) {
    return notFound;
  }
  const { user } = access;
  const parsed = commentBody.safeParse(body);
  if (!parsed.success) {
    return invalid(parsed.error);
  }
  // Threads are one level deep, so only top-level comments take replies.
  const parent = await prisma.videoComment.findFirst({
    where: { id: parentId, videoId, parentId: null },
    select: { atMs: true }
  });
  if (!parent) {
    return { ok: false, error: 'Comment not found.' };
  }

  await prisma.videoComment.create({
    data: {
      videoId,
      parentId,
      atMs: parent.atMs,
      body: parsed.data,
      authorId: user.id,
      authorName: user.name ?? user.email
    }
  });
  refresh();
  return { ok: true };
}

export async function setCommentResolved(
  videoId: string,
  id: number,
  resolved: boolean
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  await prisma.videoComment.updateMany({
    where: { id, videoId, parentId: null },
    data: { resolvedAt: resolved ? new Date() : null }
  });
  refresh();
  return { ok: true };
}

export async function deleteComment(
  videoId: string,
  id: number
): Promise<ActionResult> {
  if (!(await authorize(videoId))) {
    return notFound;
  }
  // Replies go with their parent (onDelete: Cascade).
  await prisma.videoComment.deleteMany({ where: { id, videoId } });
  refresh();
  return { ok: true };
}
