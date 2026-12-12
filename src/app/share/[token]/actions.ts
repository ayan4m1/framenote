'use server';

import { refresh } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { clientIp } from '@/lib/client-ip';
import { activeShareLinkWhere } from '@/lib/dal/videos';
import { prisma } from '@/lib/prisma';
import { hit, tooManyAttempts, type Limit } from '@/lib/rate-limit';
import { commentBody, commentInput, guestName } from '@/lib/validation';

// Argument order matches the editor actions in videos/[videoId]/actions.ts,
// plus the guest's name last, so the comment UI can call either set.

// Anyone holding the token can post, so cap how fast one address can, and
// how fast one link can fill up even from many addresses.
const WINDOW_MS = 10 * 60 * 1000;
const IP_LIMIT: Limit = { limit: 20, windowMs: WINDOW_MS };
const LINK_LIMIT: Limit = { limit: 100, windowMs: WINDOW_MS };

const closed: ActionResult = {
  ok: false,
  error: 'This link no longer accepts comments.'
};

function invalid(error: { issues: { message: string }[] }): ActionResult {
  return { ok: false, error: error.issues[0]?.message ?? 'Invalid input.' };
}

// The link if it's still active and open for comments on a ready video.
function findLink(token: string) {
  return prisma.shareLink.findFirst({
    where: {
      token,
      clipId: null,
      allowComments: true,
      video: { status: 'READY' },
      ...activeShareLinkWhere()
    },
    select: { id: true, videoId: true }
  });
}

async function rateLimit(linkId: number): Promise<ActionResult | null> {
  const results = await Promise.all([
    hit(`comment:ip:${await clientIp()}`, IP_LIMIT),
    hit(`comment:link:${linkId}`, LINK_LIMIT)
  ]);
  const blocked = results.filter((result) => !result.allowed);
  if (blocked.length === 0) {
    return null;
  }
  return { ok: false, error: tooManyAttempts(blocked, 'comment') };
}

export async function createSharedComment(
  token: string,
  input: unknown,
  name: unknown
): Promise<ActionResult> {
  const link = await findLink(token);
  if (!link) {
    return closed;
  }
  const parsedName = guestName.safeParse(name);
  if (!parsedName.success) {
    return invalid(parsedName.error);
  }
  const parsed = commentInput.safeParse(input);
  if (!parsed.success) {
    return invalid(parsed.error);
  }
  const limited = await rateLimit(link.id);
  if (limited) {
    return limited;
  }

  await prisma.videoComment.create({
    data: {
      ...parsed.data,
      videoId: link.videoId,
      authorName: parsedName.data,
      shareLinkId: link.id
    }
  });
  refresh();
  return { ok: true };
}

export async function replyToSharedComment(
  token: string,
  parentId: number,
  body: unknown,
  name: unknown
): Promise<ActionResult> {
  const link = await findLink(token);
  if (!link) {
    return closed;
  }
  const parsedName = guestName.safeParse(name);
  if (!parsedName.success) {
    return invalid(parsedName.error);
  }
  const parsed = commentBody.safeParse(body);
  if (!parsed.success) {
    return invalid(parsed.error);
  }
  const parent = await prisma.videoComment.findFirst({
    where: { id: parentId, videoId: link.videoId, parentId: null },
    select: { atMs: true }
  });
  if (!parent) {
    return { ok: false, error: 'Comment not found.' };
  }
  const limited = await rateLimit(link.id);
  if (limited) {
    return limited;
  }

  await prisma.videoComment.create({
    data: {
      videoId: link.videoId,
      parentId,
      atMs: parent.atMs,
      body: parsed.data,
      authorName: parsedName.data,
      shareLinkId: link.id
    }
  });
  refresh();
  return { ok: true };
}
