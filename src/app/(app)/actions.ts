'use server';

import { refresh } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { requireUser } from '@/lib/auth';
import { tagId, tagName, videoIds } from '@/lib/validation';
import { deleteVideos, tagVideos, untagVideos } from '@/lib/videos';

// Bulk actions for the library grid. Ids come from the client, so the
// helpers in lib/videos.ts scope every query to the caller.

function invalid(error: { issues: { message: string }[] }): ActionResult {
  return { ok: false, error: error.issues[0]?.message ?? 'Invalid input.' };
}

export async function deleteSelectedVideos(
  ids: unknown
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = videoIds.safeParse(ids);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  await deleteVideos(user.id, parsed.data);
  refresh();
  return { ok: true };
}

export async function tagSelectedVideos(
  ids: unknown,
  name: unknown
): Promise<ActionResult> {
  const user = await requireUser();
  const parsedIds = videoIds.safeParse(ids);
  if (!parsedIds.success) {
    return invalid(parsedIds.error);
  }
  const parsedName = tagName.safeParse(name);
  if (!parsedName.success) {
    return invalid(parsedName.error);
  }

  await tagVideos(user.id, parsedIds.data, parsedName.data);
  refresh();
  return { ok: true };
}

export async function untagSelectedVideos(
  ids: unknown,
  tag: unknown
): Promise<ActionResult> {
  const user = await requireUser();
  const parsedIds = videoIds.safeParse(ids);
  if (!parsedIds.success) {
    return invalid(parsedIds.error);
  }
  const parsedTag = tagId.safeParse(tag);
  if (!parsedTag.success) {
    return invalid(parsedTag.error);
  }

  await untagVideos(user.id, parsedIds.data, parsedTag.data);
  refresh();
  return { ok: true };
}
