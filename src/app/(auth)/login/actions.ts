'use server';

import { redirect } from 'next/navigation';
import { clientIp } from '@/lib/client-ip';
import {
  hit,
  resetLimit,
  tooManyAttempts,
  type Limit
} from '@/lib/rate-limit';
import { clearSession, setSession } from '@/lib/session';
import { authenticate } from '@/lib/users';
import { emailInput } from '@/lib/validation';

export type LoginState = { error?: string; email?: string };

const WINDOW_MS = 15 * 60 * 1000;
// Per address: generous enough for a shared office or NAT, but caps
// credential stuffing from one source. Every attempt counts.
const IP_LIMIT: Limit = { limit: 20, windowMs: WINDOW_MS };
// Per account: stops password guessing against one email from many
// addresses. A successful sign-in clears it.
const EMAIL_LIMIT: Limit = { limit: 5, windowMs: WINDOW_MS };

// Only allow same-origin relative paths, so ?next= can't redirect off-site.
function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === 'string' ? value : '';
  return next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

export async function login(
  _prev: LoginState,
  formData: FormData
): Promise<LoginState> {
  const email = formData.get('email');
  const password = formData.get('password');
  if (typeof email !== 'string' || typeof password !== 'string') {
    return { error: 'Enter your email and password.' };
  }

  const parsedEmail = emailInput.safeParse(email);
  const emailKey = `login:email:${parsedEmail.success ? parsedEmail.data : email.trim().toLowerCase()}`;
  // Checked before the password, so blocked attempts don't cost a bcrypt
  // comparison.
  const [byIp, byEmail] = await Promise.all([
    hit(`login:ip:${await clientIp()}`, IP_LIMIT),
    hit(emailKey, EMAIL_LIMIT)
  ]);
  const blocked = [byIp, byEmail].filter((result) => !result.allowed);
  if (blocked.length > 0) {
    return { error: tooManyAttempts(blocked, 'sign-in'), email };
  }

  const userId = await authenticate(email, password);
  if (userId === null) {
    // Same message whether the email or the password was wrong.
    return { error: 'Incorrect email or password.', email };
  }

  await resetLimit(emailKey);
  await setSession(userId);
  redirect(safeNext(formData.get('next')));
}

export async function logout() {
  await clearSession();
  redirect('/login');
}
