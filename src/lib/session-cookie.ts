// Kept separate from session.ts so proxy.ts can import it without pulling in
// next/headers or node:crypto.
export const SESSION_COOKIE = 'framenote_session';
