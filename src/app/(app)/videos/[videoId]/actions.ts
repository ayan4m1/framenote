'use server';

import { randomBytes } from 'node:crypto';
import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import type { ActionResult } from '@/lib/action-result';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { enqueueDeleteMedia } from '@/lib/queue';
import {
  annotationInput,
  annotationPatch,
  pausePointMs,
  shareLinkExpiry,
  type ShareLinkExpiry,
  timeRescaleInput,
  videoTitle
} from '@/lib/validation';

// Server actions are reachable by direct POST, so every one re-checks the
// session and that the video belongs to the caller.
async function authorize(videoId: string) {
  const user = await requireUser();
  const video = await prisma.video.findFirst({
    where: { id: videoId, uploaderId: user.id },
    select: { id: true }
  });
  return video ? user : null;
}

const notFound: ActionResult = { ok: false, error: 'Video not found.' };

function invalid(error: { issues: { message: string }[] }): ActionResult {
  return { ok: false, error: error.issues[0]?.message ?? 'Invalid input.' };
}

export async function renameVideo(
  videoId: string,
  title: unknown
): Promise<ActionResult> {
  if (!(await authorize(videoId))) return notFound;
  const parsed = videoTitle.safeParse(title);
  if (!parsed.success) return invalid(parsed.error);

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
  const user = await authorize(videoId);
  if (!user) return notFound;
  const parsed = annotationInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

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
  if (!(await authorize(videoId))) return notFound;
  const parsed = annotationPatch.safeParse(patch);
  if (!parsed.success) return invalid(parsed.error);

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
  if (!(await authorize(videoId))) return notFound;
  await prisma.videoAnnotation.deleteMany({ where: { id, videoId } });
  refresh();
  return { ok: true };
}

export async function createPausePoint(
  videoId: string,
  atMs: unknown
): Promise<ActionResult> {
  const user = await authorize(videoId);
  if (!user) return notFound;
  const parsed = pausePointMs.safeParse(atMs);
  if (!parsed.success) return invalid(parsed.error);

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
  if (!(await authorize(videoId))) return notFound;
  const parsed = pausePointMs.safeParse(atMs);
  if (!parsed.success) return invalid(parsed.error);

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
  if (!(await authorize(videoId))) return notFound;
  await prisma.videoPausePoint.deleteMany({ where: { id, videoId } });
  refresh();
  return { ok: true };
}

export async function createTimeRescale(
  videoId: string,
  input: unknown
): Promise<ActionResult> {
  const user = await authorize(videoId);
  if (!user) return notFound;
  const parsed = timeRescaleInput.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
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
  if (!(await authorize(videoId))) return notFound;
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

export async function createShareLink(
  videoId: string,
  expiry: unknown
): Promise<ActionResult> {
  const user = await authorize(videoId);
  if (!user) return notFound;
  const parsed = shareLinkExpiry.safeParse(expiry);
  if (!parsed.success) return invalid(parsed.error);

  const days = EXPIRY_DAYS[parsed.data];
  await prisma.shareLink.create({
    data: {
      token: randomBytes(24).toString('base64url'),
      videoId,
      createdById: user.id,
      expiresAt: days ? new Date(Date.now() + days * 86_400_000) : null
    }
  });
  refresh();
  return { ok: true };
}

export async function revokeShareLink(
  videoId: string,
  id: number
): Promise<ActionResult> {
  if (!(await authorize(videoId))) return notFound;
  await prisma.shareLink.updateMany({
    where: { id, videoId, revokedAt: null },
    data: { revokedAt: new Date() }
  });
  refresh();
  return { ok: true };
}

export async function deleteVideo(videoId: string): Promise<ActionResult> {
  if (!(await authorize(videoId))) return notFound;
  // Files live on the worker's volumes, so the worker removes them.
  await enqueueDeleteMedia({ videoId });
  // Annotations, pause points, time scaling and share links cascade.
  await prisma.video.delete({ where: { id: videoId } });
  redirect('/');
}
