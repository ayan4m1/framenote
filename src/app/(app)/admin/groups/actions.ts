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
import type { UserGroupInput } from '@/lib/validation';

// Server actions are reachable by direct POST, so every one re-checks that
// the caller is an admin.
async function isAdmin() {
  const user = await requireUser();
  return user.role === 'ADMIN';
}

const forbidden: ActionResult = {
  ok: false,
  error: 'Only admins can manage groups.'
};

// Admin-created groups have no owner, so only admins manage them.
export async function createGroup(
  input: UserGroupInput
): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  return createUserGroup(input, null);
}

export async function updateGroup(
  groupId: number,
  input: UserGroupInput
): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  return renameUserGroup(groupId, input);
}

export async function deleteGroup(groupId: number): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  await deleteUserGroup(groupId);
  redirect('/admin/groups');
}

export async function addGroupMember(
  groupId: number,
  email: unknown
): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  return addUserGroupMember(groupId, email, await requireUser());
}

export async function removeGroupMember(
  groupId: number,
  userId: number
): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  return removeUserGroupMember(groupId, userId);
}
