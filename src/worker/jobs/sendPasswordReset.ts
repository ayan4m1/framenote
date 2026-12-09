import type { SendPasswordResetJob } from '@/lib/jobs';
import { PASSWORD_RESET_TTL_MS } from '@/lib/password-reset';
import { sendMail } from '../mail';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendPasswordReset({ to, url }: SendPasswordResetJob) {
  const minutes = PASSWORD_RESET_TTL_MS / 60_000;
  return sendMail({
    to,
    subject: 'Reset your Framenote password',
    text: [
      'Someone asked to reset the password for your Framenote account.',
      '',
      `Set a new password here (the link expires in ${minutes} minutes):`,
      url,
      '',
      'If this wasn’t you, ignore this email; your password won’t change.'
    ].join('\n'),
    html: `<p>Someone asked to reset the password for your Framenote account.</p>
<p><a href="${escapeHtml(url)}">Set a new password</a> (the link expires in ${minutes} minutes).</p>
<p>If this wasn’t you, ignore this email; your password won’t change.</p>`
  });
}
