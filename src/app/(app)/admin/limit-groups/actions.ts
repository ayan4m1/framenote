'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { Prisma } from '@/generated/prisma/client';
import type { ActionResult } from '@/lib/action-result';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { formatBytes, uploadSizeCap } from '@/lib/uploads';
import {
  emailInput,
  limitGroupInput,
  type LimitGroupInput
} from '@/lib/validation';

// Server actions are reachable by direct POST, so every one re-checks that
// the caller is an admin.
async function isAdmin() {
  const user = await requireUser();
  return user.role === 'ADMIN';
}

const forbidden: ActionResult = {
  ok: false,
  error: 'Only admins can manage limit groups.'
};
const groupNotFound: ActionResult = {
  ok: false,
  error: 'Limit group not found.'
};
const groupExists: ActionResult = {
  ok: false,
  error: 'A limit group with that name already exists.'
};

function invalid(error: { issues: { message: string }[] }): ActionResult {
  return { ok: false, error: error.issues[0]?.message ?? 'Invalid input.' };
}

// Runs a write, mapping the expected Prisma errors to messages.
async function write(run: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await run();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return groupExists;
      }
      if (error.code === 'P2025') {
        return groupNotFound;
      }
    }
    throw error;
  }
  refresh();
  return { ok: true };
}

const MB = 1000 ** 2;
const toBytes = (mb: number | null) =>
  mb === null ? null : BigInt(Math.max(1, Math.round(mb * MB)));

function parseGroup(input: unknown) {
  const parsed = limitGroupInput.safeParse(input);
  if (!parsed.success) {
    return { error: invalid(parsed.error) };
  }
  const { name, maxUploadSizeMb, maxTotalUploadSizeMb } = parsed.data;

  // tusd rejects anything over its cap before the app sees it.
  const ceiling = uploadSizeCap();
  if (maxUploadSizeMb !== null && maxUploadSizeMb * MB > ceiling) {
    return {
      error: {
        ok: false,
        error: `Per-file limit can't exceed the server's ${formatBytes(ceiling)} upload cap.`
      } satisfies ActionResult
    };
  }
  return {
    data: {
      name,
      maxUploadSize: toBytes(maxUploadSizeMb),
      maxTotalUploadSize: toBytes(maxTotalUploadSizeMb)
    }
  };
}

export async function createLimitGroup(
  input: LimitGroupInput
): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  const { data, error } = parseGroup(input);
  if (!data) {
    return error;
  }
  return write(() => prisma.limitGroup.create({ data }));
}

export async function updateLimitGroup(
  groupId: number,
  input: LimitGroupInput
): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  const { data, error } = parseGroup(input);
  if (!data) {
    return error;
  }
  return write(() =>
    prisma.limitGroup.update({ where: { id: groupId }, data })
  );
}

export async function deleteLimitGroup(groupId: number): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  // Memberships cascade; the users themselves are untouched.
  await prisma.limitGroup.deleteMany({ where: { id: groupId } });
  redirect('/admin/limit-groups');
}

export async function addLimitGroupMember(
  groupId: number,
  email: unknown
): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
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
    prisma.limitGroup.update({
      where: { id: groupId },
      data: { users: { connect: { id: user.id } } }
    })
  );
}

export async function removeLimitGroupMember(
  groupId: number,
  userId: number
): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return forbidden;
  }
  return write(() =>
    prisma.limitGroup.update({
      where: { id: groupId },
      data: { users: { disconnect: { id: userId } } }
    })
  );
}
