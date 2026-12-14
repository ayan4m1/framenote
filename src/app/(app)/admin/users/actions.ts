'use server';

import { refresh } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { requireUser } from '@/lib/auth';
import { hashPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';
import { enqueueDeleteMedia } from '@/lib/queue';
import { createUser as insertUser } from '@/lib/users';
import {
  passwordInput,
  userRoleInput,
  type NewUserInput
} from '@/lib/validation';

// Server actions are reachable by direct POST, so every one re-checks that
// the caller is an admin. Returns the admin, or null.
async function requireAdminUser() {
  const user = await requireUser();
  return user.role === 'ADMIN' ? user : null;
}

const forbidden: ActionResult = {
  ok: false,
  error: 'Only admins can manage users.'
};
const userNotFound: ActionResult = { ok: false, error: 'User not found.' };

function invalid(error: { issues: { message: string }[] }): ActionResult {
  return { ok: false, error: error.issues[0]?.message ?? 'Invalid input.' };
}

export type UserSuggestion = { email: string; name: string | null };

// Email autocomplete for the admin member forms. Non-admins get nothing, so
// this can't be used to probe for registered addresses.
export async function searchUsers(query: unknown): Promise<UserSuggestion[]> {
  if (!(await requireAdminUser())) {
    return [];
  }
  const term = typeof query === 'string' ? query.trim().slice(0, 100) : '';
  if (!term) {
    return [];
  }
  return prisma.user.findMany({
    where: {
      OR: [
        { email: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } }
      ]
    },
    select: { email: true, name: true },
    orderBy: { email: 'asc' },
    take: 10
  });
}

export async function createUser(
  input: NewUserInput,
  role: unknown
): Promise<ActionResult> {
  if (!(await requireAdminUser())) {
    return forbidden;
  }
  const parsedRole = userRoleInput.safeParse(role);
  if (!parsedRole.success) {
    return invalid(parsedRole.error);
  }

  // Admins can add users even when public sign-up is disabled.
  const result = await insertUser(input, parsedRole.data);
  if (!result.ok) {
    return result;
  }
  refresh();
  return { ok: true };
}

export async function setUserPassword(
  userId: number,
  password: unknown
): Promise<ActionResult> {
  if (!(await requireAdminUser())) {
    return forbidden;
  }
  const parsed = passwordInput.safeParse(password);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  // Any outstanding reset link stops working once the password changes.
  const { count } = await prisma.user.updateMany({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(parsed.data),
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null
    }
  });
  return count ? { ok: true } : userNotFound;
}

export async function setUserRole(
  userId: number,
  role: unknown
): Promise<ActionResult> {
  const admin = await requireAdminUser();
  if (!admin) {
    return forbidden;
  }
  // Keeps an admin from locking themselves (and possibly everyone) out.
  if (userId === admin.id) {
    return { ok: false, error: 'You can’t change your own role.' };
  }
  const parsed = userRoleInput.safeParse(role);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  const { count } = await prisma.user.updateMany({
    where: { id: userId },
    data: { role: parsed.data }
  });
  refresh();
  return count ? { ok: true } : userNotFound;
}

export async function deleteUser(userId: number): Promise<ActionResult> {
  const admin = await requireAdminUser();
  if (!admin) {
    return forbidden;
  }
  if (userId === admin.id) {
    return { ok: false, error: 'You can’t delete your own account.' };
  }

  const videos = await prisma.video.findMany({
    where: { uploaderId: userId },
    select: { id: true }
  });
  const videoIds = videos.map((video) => video.id);
  const byUser = { createdById: userId };
  // Clips they exported from other users' videos; clips of their own videos
  // go with the video's media directory.
  const otherClips = await prisma.videoClip.findMany({
    where: { ...byUser, video: { uploaderId: { not: userId } } },
    select: { id: true, videoId: true }
  });

  // Annotations, pause points, time scaling, clips and share links on the
  // user's videos cascade; anything they created on other videos is removed
  // too.
  const results = await prisma.$transaction([
    prisma.videoAnnotation.deleteMany({ where: byUser }),
    prisma.videoPausePoint.deleteMany({ where: byUser }),
    prisma.videoTimeRescale.deleteMany({ where: byUser }),
    prisma.shareLink.deleteMany({ where: byUser }),
    prisma.videoClip.deleteMany({ where: byUser }),
    prisma.video.deleteMany({ where: { uploaderId: userId } }),
    prisma.user.deleteMany({ where: { id: userId } })
  ]);
  if (!results[6].count) {
    return userNotFound;
  }

  // Files live on the worker's volumes, so the worker removes them. Queued
  // after the rows are gone, so a failed delete never loses media.
  await Promise.all([
    ...videoIds.map((videoId) => enqueueDeleteMedia({ videoId })),
    ...otherClips.map(({ id, videoId }) =>
      enqueueDeleteMedia({ videoId, clipId: id })
    )
  ]);
  refresh();
  return { ok: true };
}
