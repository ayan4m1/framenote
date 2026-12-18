'use server';

import { refresh } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { requireUser } from '@/lib/auth';
import { hashPassword, verifyPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';
import { hit, resetLimit, tooManyAttempts, type Limit } from '@/lib/rate-limit';
import { passwordInput, userNameInput } from '@/lib/validation';

// Same as sign-in's per-account limit: stops a hijacked session from being
// used to guess the current password. A successful change clears it.
const PASSWORD_LIMIT: Limit = { limit: 5, windowMs: 15 * 60 * 1000 };

function invalid(error: { issues: { message: string }[] }): ActionResult {
  return { ok: false, error: error.issues[0]?.message ?? 'Invalid input.' };
}

export async function updateName(name: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = userNameInput.safeParse(name);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { name: parsed.data }
  });
  refresh();
  return { ok: true };
}

export async function changePassword(
  current: unknown,
  next: unknown
): Promise<ActionResult> {
  const user = await requireUser();
  if (typeof current !== 'string' || !current) {
    return { ok: false, error: 'Enter your current password.' };
  }
  const parsed = passwordInput.safeParse(next);
  if (!parsed.success) {
    return invalid(parsed.error);
  }

  // Checked before the password, so blocked attempts don't cost a bcrypt
  // comparison.
  const key = `password-change:user:${user.id}`;
  const attempt = await hit(key, PASSWORD_LIMIT);
  if (!attempt.allowed) {
    return { ok: false, error: tooManyAttempts([attempt], 'password change') };
  }

  const { passwordHash } = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { passwordHash: true }
  });
  if (!(await verifyPassword(current, passwordHash))) {
    return { ok: false, error: 'Your current password is incorrect.' };
  }

  // Any outstanding reset link stops working once the password changes.
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(parsed.data),
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null
    }
  });
  await resetLimit(key);
  return { ok: true };
}
