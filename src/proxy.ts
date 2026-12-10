import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session-cookie';

// Optimistic check only: redirects visitors with no session cookie to /login.
// Pages and actions still verify the session with requireUser().
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.next();
  }

  const login = new URL('/login', request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== '/') {
    login.searchParams.set('next', next);
  }
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except login, sign-up, password reset, share links, API
  // routes, Next internals and static files.
  matcher: [
    '/((?!login|signup|forgot-password|reset-password/|share/|api/|_next/|favicon.ico|.*\\.[\\w]+$).*)'
  ]
};
