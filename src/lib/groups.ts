import 'server-only';
import { refresh } from 'next/cache';
import { Prisma } from '@/generated/prisma/client';
import type { ActionResult } from '@/lib/action-result';
import { prisma } from '@/lib/prisma';
import { emailInput, userGroupInput } from '@/lib/validation';

// User group writes shared by the admin pages and members' own /groups pages.
// Callers have already checked the caller may manage the group.

export function invalid(error: {
  issues: { message: string }[];
}): ActionResult {
  return { ok: false, error: error.issues[0]?.message ?? 'Invalid input.' };
}

// Runs a write, mapping the expected Prisma errors to messages.
async function write(run: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await run();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return { ok: false, error: 'A group with that name already exists.' };
      }
      if (error.code === 'P2025') {
        return { ok: false, error: 'Group not found.' };
      }
    }
    throw error;
  }
  refresh();
  return { ok: true };
}

// Creates a group; with an owner, they manage it and start as its only member.
export async function createUserGroup(
  input: unknown,
  ownerId: number | null
): Promise<ActionResult> {
  const parsed = userGroupInput.safeParse(input);
  if (!parsed.success) {
    return invalid(parsed.error);
  }
  return write(() =>
    prisma.userGroup.create({
      data: {
        ...parsed.data,
        ...(ownerId !== null && {
          ownerId,
          users: { connect: { id: ownerId } }
        })
      }
    })
  );
}

export async function renameUserGroup(
  groupId: number,
  input: unknown
): Promise<ActionResult> {
  const parsed = userGroupInput.safeParse(input);
  if (!parsed.success) {
    return invalid(parsed.error);
  }
  return write(() =>
    prisma.userGroup.update({ where: { id: groupId }, data: parsed.data })
  );
}

// Memberships and video shares cascade; users and videos are untouched.
export async function deleteUserGroup(groupId: number) {
  await prisma.userGroup.deleteMany({ where: { id: groupId } });
}

export async function addUserGroupMember(
  groupId: number,
  email: unknown
): Promise<ActionResult> {
  const parsed = emailInput.safeParse(email);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data },
    select: { id: true }
  });
  if (!user) {
    return { ok: false, error: 'No user has that email address.' };
  }

  // Connecting an existing member is a no-op.
  return write(() =>
    prisma.userGroup.update({
      where: { id: groupId },
      data: { users: { connect: { id: user.id } } }
    })
  );
}

export function removeUserGroupMember(
  groupId: number,
  userId: number
): Promise<ActionResult> {
  // Videos the member shared with the group stop being editable by it; only
  // uploaders share videos, so those are their uploads.
  return write(() =>
    prisma.$transaction(async (tx) => {
      const videos = await tx.video.findMany({
        where: { uploaderId: userId, editorGroups: { some: { id: groupId } } },
        select: { id: true }
      });
      await tx.userGroup.update({
        where: { id: groupId },
        data: {
          users: { disconnect: { id: userId } },
          videos: { disconnect: videos }
        }
      });
    })
  );
}
