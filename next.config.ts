import { MAX_DRAWING_BYTES } from '@/features/drawings/constants';

import type { NextConfig } from 'next';

// In production Caddy proxies /files/* to tusd and serves /media/*. Under
// `next dev` there is no gateway, so proxy them here (tusd and the media file
// server are published by docker-compose.dev.yml).
const TUSD_URL = process.env.TUSD_URL ?? 'http://localhost:1080';
const MEDIA_URL = process.env.MEDIA_URL ?? 'http://localhost:1081';

const nextConfig: NextConfig = {
  output: 'standalone',
  cacheComponents: true,
  partialPrefetching: true,
  // tus upload URLs live under /files/; don't 308 them to /files.
  skipTrailingSlashRedirect: true,
  experimental: {
    serverActions: {
      // Drawn annotations upload their PNG through a server action; leave
      // room for MAX_DRAWING_BYTES plus multipart overhead.
      bodySizeLimit: `${MAX_DRAWING_BYTES / 1000 / 1000 + 1}mb`
    }
  },
  async rewrites() {
    if (process.env.NODE_ENV === 'production') {
      return [];
    }
    return [
      { source: '/files/', destination: `${TUSD_URL}/files/` },
      { source: '/files/:path*', destination: `${TUSD_URL}/files/:path*` },
      // Strips the /media prefix, like Caddy's handle_path.
      { source: '/media/:path*', destination: `${MEDIA_URL}/:path*` }
    ];
  }
};

export default nextConfig;
