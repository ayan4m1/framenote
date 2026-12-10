'use server';

import { redirect } from 'next/navigation';
import { resetPassword } from '@/lib/password-reset';
import { setSession } from '@/lib/session';

export type ResetPasswordState = { error?: string };

export async function submitPasswordReset(
  _prev: ResetPasswordState,
  formData: FormData
): Promise<ResetPasswordState> {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === 'string' ? value : '';
  };
  const password = field('password');
  if (password !== field('confirm')) {
    return { error: 'Passwords don’t match.' };
  }

  // Tokens are 256 random bits and are checked before any bcrypt work, so
  // guessing them needs no rate limit.
  const result = await resetPassword(field('token'), password);
  if (!result.ok) {
    return { error: result.error };
  }

  await setSession(result.userId);
  redirect('/');
}
