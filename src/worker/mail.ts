import nodemailer, { type Transporter } from 'nodemailer';

let transport: Transporter | undefined;

// Built on first use, so the worker still starts (and processes videos)
// when SMTP isn't configured; only mail jobs fail.
function getTransport() {
  if (transport) {
    return transport;
  }

  const host = process.env.SMTP_HOST;
  if (!host) {
    throw new Error('SMTP_HOST is not set');
  }
  const user = process.env.SMTP_USERNAME;

  transport = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT) || 587,
    // true: TLS from the start (usually port 465). false: plain connection,
    // upgraded with STARTTLS when the server offers it (usually 587 or 25).
    secure: process.env.SMTP_TLS === 'true',
    auth: user ? { user, pass: process.env.SMTP_PASSWORD } : undefined
  });
  return transport;
}

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendMail(message: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  const from = process.env.SMTP_FROM || process.env.SMTP_USERNAME;
  if (!from) {
    throw new Error('SMTP_FROM is not set');
  }
  return getTransport().sendMail({ from, ...message });
}
