'use server';

import { clientIp } from '@/lib/client-ip';
import { createPasswordResetToken } from '@/lib/password-reset';
import { enqueuePasswordReset } from '@/lib/queue';
import { hit, tooManyAttempts, type Limit } from '@/lib/rate-limit';
import { emailInput } from '@/lib/validation';

export type ForgotPasswordState = {
  error?: string;
  email?: string;
  sent?: boolean;
};

const WINDOW_MS = 60 * 60 * 1000;
// Per address: limits using the form to send mail to many inboxes.
const IP_LIMIT: Limit = { limit: 10, windowMs: WINDOW_MS };
// Per account: limits flooding one inbox with reset emails.
const EMAIL_LIMIT: Limit = { limit: 3, windowMs: WINDOW_MS };

export async function requestPasswordReset(
  _prev: ForgotPasswordState,
  formData: FormData
): Promise<ForgotPasswordState> {
  const raw = formData.get('email');
  const typed = typeof raw === 'string' ? raw : '';
  const parsed = emailInput.safeParse(typed);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message, email: typed };
  }
  const email = parsed.data;

  const [byIp, byEmail] = await Promise.all([
    hit(`reset:ip:${await clientIp()}`, IP_LIMIT),
    hit(`reset:email:${email}`, EMAIL_LIMIT)
  ]);
  const blocked = [byIp, byEmail].filter((result) => !result.allowed);
  if (blocked.length > 0) {
    return { error: tooManyAttempts(blocked, 'password reset'), email };
  }

  const token = await createPasswordResetToken(email);
  if (token) {
    const url = new URL(
      `/reset-password/${token}`,
      process.env.PUBLIC_URL ?? 'http://localhost:3000'
    );
    await enqueuePasswordReset({ to: email, url: url.toString() });
  }

  // Same response whether or not the account exists, so the form can't be
  // used to find out which emails are registered.
  return { sent: true, email };
}
