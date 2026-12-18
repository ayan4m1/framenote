'use server';

import { refresh } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { requireUser } from '@/lib/auth';
import { videoIds } from '@/lib/validation';
import { deleteVideos, retryProcessing as requeue } from '@/lib/videos';

// Server actions are reachable by direct POST, so every one re-checks that
// the caller is an admin. Admins act on any uploader's videos.
async function isAdmin() {
  const user = await requireUser();
  return user.role === 'ADMIN';
}

const forbidden: ActionResult = {
  ok: false,
  error: 'Only admins can manage videos.'
};
const notFound: ActionResult = { ok: false, error: 'Video not found.' };

export async function deleteVideo(videoId: string): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  if (!(await deleteVideos(null, [videoId]))) {
    return notFound;
  }
  refresh();
  return { ok: true };
}

// Ids that were already deleted are skipped rather than reported.
export async function deleteSelectedVideos(
  ids: unknown
): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  const parsed = videoIds.safeParse(ids);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid input.'
    };
  }

  await deleteVideos(null, parsed.data);
  refresh();
  return { ok: true };
}

export async function retryProcessing(videoId: string): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  if (!(await requeue(null, videoId))) {
    return { ok: false, error: 'Only failed videos can be retried.' };
  }
  refresh();
  return { ok: true };
}
