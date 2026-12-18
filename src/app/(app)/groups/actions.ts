'use server';

import { redirect } from 'next/navigation';
import type { ActionResult } from '@/lib/action-result';
import { requireUser } from '@/lib/auth';
import {
  addUserGroupMember,
  createUserGroup,
  deleteUserGroup,
  removeUserGroupMember,
  renameUserGroup
} from '@/lib/groups';
import { prisma } from '@/lib/prisma';
import { hit, tooManyAttempts, type Limit } from '@/lib/rate-limit';
import type { UserGroupInput } from '@/lib/validation';

// Adding a member reports whether an email has an account, so cap lookups to
// keep the form from being used to enumerate users.
const ADD_MEMBER_LIMIT: Limit = { limit: 30, windowMs: 15 * 60_000 };

const notOwner: ActionResult = {
  ok: false,
  error: 'Only the group’s owner can change it.'
};

// Server actions are reachable by direct POST, so every write re-checks that
// the caller owns the group. Returns the caller's id when they do.
async function requireOwner(groupId: number) {
  const user = await requireUser();
  const owned = await prisma.userGroup.count({
    where: { id: groupId, ownerId: user.id }
  });
  return owned > 0 ? user.id : null;
}

export async function createGroup(
  input: UserGroupInput
): Promise<ActionResult> {
  const user = await requireUser();
  return createUserGroup(input, user.id);
}

export async function updateGroup(
  groupId: number,
  input: UserGroupInput
): Promise<ActionResult> {
  if (!(await requireOwner(groupId))) {
    return notOwner;
  }
  return renameUserGroup(groupId, input);
}

export async function deleteGroup(groupId: number): Promise<ActionResult> {
  if (!(await requireOwner(groupId))) {
    return notOwner;
  }
  await deleteUserGroup(groupId);
  redirect('/groups');
}

export async function addGroupMember(
  groupId: number,
  email: unknown
): Promise<ActionResult> {
  const ownerId = await requireOwner(groupId);
  if (!ownerId) {
    return notOwner;
  }
  const attempt = await hit(`group-member:user:${ownerId}`, ADD_MEMBER_LIMIT);
  if (!attempt.allowed) {
    return { ok: false, error: tooManyAttempts([attempt], 'add member') };
  }
  return addUserGroupMember(groupId, email, await requireUser());
}

export async function removeGroupMember(
  groupId: number,
  userId: number
): Promise<ActionResult> {
  const ownerId = await requireOwner(groupId);
  if (!ownerId) {
    return notOwner;
  }
  if (userId === ownerId) {
    return { ok: false, error: 'You can’t remove yourself from your group.' };
  }
  return removeUserGroupMember(groupId, userId);
}
