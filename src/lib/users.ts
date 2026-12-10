// Shared by the sign-up action and scripts/create-user.ts, so no server-only
// or next/* imports here.
import { Prisma } from '@/generated/prisma/client';
import type { UserRole } from '@/generated/prisma/enums';
import { hashPassword, verifyNothing, verifyPassword } from '@/lib/password';
import { prisma } from '@/lib/prisma';
import { emailInput, newUserInput, type NewUserInput } from '@/lib/validation';

export type CreateUserResult =
  | { ok: true; user: { id: number; email: string; role: UserRole } }
  | { ok: false; error: string };

// `role` is separate from the validated input so sign-up can never set it.
export async function createUser(
  input: NewUserInput,
  role: UserRole = 'USER'
): Promise<CreateUserResult> {
  const parsed = newUserInput.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid input.'
    };
  }
  const { email, name, password } = parsed.data;

  try {
    const user = await prisma.user.create({
      data: { email, name, role, passwordHash: await hashPassword(password) },
      select: { id: true, email: true, role: true }
    });
    return { ok: true, user };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return { ok: false, error: 'An account with that email already exists.' };
    }
    throw error;
  }
}

// Returns the user's id when the email and password match, otherwise null.
export async function authenticate(email: string, password: string) {
  const parsed = emailInput.safeParse(email);
  const user = parsed.success
    ? await prisma.user.findUnique({
        where: { email: parsed.data },
        select: { id: true, passwordHash: true }
      })
    : null;

  const valid = user
    ? await verifyPassword(password, user.passwordHash)
    : await verifyNothing(password);
  return valid && user ? user.id : null;
}

export function signupEnabled() {
  return process.env.SIGNUP_ENABLED !== 'false';
}
