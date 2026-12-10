import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { io } from 'next/cache';
import { cookies } from 'next/headers';
import { SESSION_COOKIE } from '@/lib/session-cookie';

const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export type Session = { userId: number; exp: number };

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 16) {
    throw new Error('SESSION_SECRET must be set to at least 16 characters');
  }
  return value;
}

function sign(data: string) {
  return createHmac('sha256', secret()).update(data).digest('base64url');
}

// Cookie value is `<base64url(json)>.<hmac>`; it is signed, not encrypted, so
// keep the payload to non-sensitive identifiers.
export function encodeSession(userId: number): string {
  const payload: Session = {
    userId,
    exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS
  };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${data}.${sign(data)}`;
}

export function decodeSession(token: string | undefined): Session | null {
  if (!token) {
    return null;
  }
  const [data, signature] = token.split('.');
  if (!data || !signature) {
    return null;
  }

  const expected = Buffer.from(sign(data));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }

  try {
    const session = JSON.parse(
      Buffer.from(data, 'base64url').toString()
    ) as Session;
    if (typeof session.userId !== 'number') {
      return null;
    }
    if (session.exp < Date.now() / 1000) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

// For requests that don't go through next/headers (e.g. tusd hooks, which
// forward the browser's Cookie header in the hook payload).
export function sessionFromCookieHeader(header: string | undefined) {
  if (!header) {
    return null;
  }
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE) {
      return decodeSession(rest.join('='));
    }
  }
  return null;
}

// cookies() can resolve during runtime prerendering; io() keeps decodeSession's
// Date.now() read out of the prerender.
export async function getSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  await io();
  return decodeSession(token);
}

export async function setSession(userId: number) {
  (await cookies()).set(SESSION_COOKIE, encodeSession(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.PUBLIC_URL?.startsWith('https://') ?? false,
    path: '/',
    maxAge: MAX_AGE_SECONDS
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
