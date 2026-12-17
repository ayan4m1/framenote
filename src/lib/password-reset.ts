// Password reset tokens. The emailed token is random; only its SHA-256 is
// stored, so a database leak doesn't hand out working reset links. No
// server-only import: jobs.ts (shared with the worker) reads the TTL.
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';
import { emailInput, passwordInput } from '@/lib/validation';

// Password reset tokens expire after one hour by default
export const PASSWORD_RESET_TTL_MS =
  Number(process.env.PASSWORD_RESET_TTL_MS) || 60 * 60 * 1000;

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

// Issues a new token for the account with this email, replacing any earlier
// one. Returns null when there is no such account.
export async function createPasswordResetToken(email: string) {
  const parsed = emailInput.safeParse(email);
  if (!parsed.success) {
    return null;
  }

  const token = randomBytes(32).toString('base64url');
  const { count } = await prisma.user.updateMany({
    where: { email: parsed.data },
    data: {
      passwordResetTokenHash: hashToken(token),
      passwordResetExpiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS)
    }
  });
  return count > 0 ? token : null;
}

function validTokenWhere(token: string) {
  return {
    passwordResetTokenHash: hashToken(token),
    passwordResetExpiresAt: { gt: new Date() }
  };
}

export async function isPasswordResetTokenValid(token: string) {
  const user = await prisma.user.findFirst({
    where: validTokenWhere(token),
    select: { id: true }
  });
  return user !== null;
}

export type ResetPasswordResult =
  | { ok: true; userId: number }
  | { ok: false; error: string };

const INVALID_TOKEN = 'This reset link is invalid or has expired.';

// Sets the new password and consumes the token.
export async function resetPassword(
  token: string,
  password: string
): Promise<ResetPasswordResult> {
  const user = await prisma.user.findFirst({
    where: validTokenWhere(token),
    select: { id: true }
  });
  if (!user) {
    return { ok: false, error: INVALID_TOKEN };
  }

  const parsed = passwordInput.safeParse(password);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid password.'
    };
  }

  // Re-checks the token in the update, so two concurrent requests can't both
  // use it.
  const { count } = await prisma.user.updateMany({
    where: { id: user.id, ...validTokenWhere(token) },
    data: {
      passwordHash: await hashPassword(parsed.data),
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null
    }
  });
  if (count === 0) {
    return { ok: false, error: INVALID_TOKEN };
  }
  return { ok: true, userId: user.id };
}
