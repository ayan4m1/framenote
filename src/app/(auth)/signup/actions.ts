'use server';

import { redirect } from 'next/navigation';
import { clientIp } from '@/lib/client-ip';
import { hit, tooManyAttempts, type Limit } from '@/lib/rate-limit';
import { setSession } from '@/lib/session';
import { createUser, signupEnabled } from '@/lib/users';

export type SignupState = { error?: string; email?: string; name?: string };

// Per address, counting every attempt: limits account spam and probing
// which emails are registered ("already exists"), and each valid attempt
// costs a bcrypt hash.
const IP_LIMIT: Limit = { limit: 10, windowMs: 60 * 60 * 1000 };

export async function signup(
  _prev: SignupState,
  formData: FormData
): Promise<SignupState> {
  if (!signupEnabled()) {
    return { error: 'Sign-up is disabled on this server.' };
  }

  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === 'string' ? value : '';
  };
  const email = field('email');
  const name = field('name');
  const password = field('password');

  const byIp = await hit(`signup:ip:${await clientIp()}`, IP_LIMIT);
  if (!byIp.allowed) {
    return { error: tooManyAttempts([byIp], 'sign-up'), email, name };
  }

  // Echo back what was typed (never the password) so the form keeps it.
  if (password !== field('confirm')) {
    return { error: 'Passwords don’t match.', email, name };
  }

  const result = await createUser({ email, name, password });
  if (!result.ok) {
    return { error: result.error, email, name };
  }

  await setSession(result.user.id);
  redirect('/');
}
