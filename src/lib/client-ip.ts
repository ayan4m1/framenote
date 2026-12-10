import 'server-only';
import { isIPv6 } from 'node:net';
import { headers } from 'next/headers';

// Expand an IPv6 address and keep its /64 network: one host usually controls
// a whole /64, so limiting single addresses would be trivial to rotate past.
function ipv6Network(ip: string) {
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups =
    tail === undefined
      ? left
      : [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  return `${groups
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(':')}::/64`;
}

// The client address to rate limit on. Caddy has no trusted_proxies, so it
// replaces any X-Forwarded-For the client sent; the last entry is the address
// Caddy saw. Without a proxy in front (e.g. `next dev`), this is whatever the
// Next.js server recorded.
export async function clientIp() {
  const forwarded = (await headers()).get('x-forwarded-for');
  const ip = forwarded
    ?.split(',')
    .at(-1)
    ?.trim()
    .replace(/^::ffff:/, '');
  if (!ip) {
    return 'unknown';
  }
  return isIPv6(ip) ? ipv6Network(ip.split('%')[0]) : ip;
}
