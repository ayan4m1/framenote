'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { ClipStatus } from '@/generated/prisma/enums';

type StatusEvent = {
  status: string;
  clips?: { id: string; status: ClipStatus }[];
};

// While any of `processingIds` render, follows /api/videos/<id>/events and
// refreshes the route whenever one settles, so server components re-read the
// clip list. The ids go to the server so a clip that finished before the
// stream connected is still reported. The server closes the stream once
// nothing is rendering.
export function useClipStatus(videoId: string, processingIds: string[]) {
  const router = useRouter();
  // A string dependency, so a re-render with the same clips keeps the stream.
  const key = processingIds.join(',');

  useEffect(() => {
    if (!key) {
      return;
    }
    const rendering = key.split(',');

    const source = new EventSource(
      `/api/videos/${videoId}/events?clips=${encodeURIComponent(key)}`
    );
    source.onmessage = (message) => {
      const event = JSON.parse(message.data) as StatusEvent;
      const statuses = new Map(
        (event.clips ?? []).map((clip) => [clip.id, clip.status])
      );
      // A clip missing from the payload was deleted, which also settles it.
      const settled = rendering.some((id) => statuses.get(id) !== 'PROCESSING');
      if (event.status === 'DELETED' || settled) {
        source.close();
        router.refresh();
      }
    };
    source.onerror = () => source.close();

    return () => source.close();
  }, [videoId, key, router]);
}
