'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { VideoStatus } from '@/generated/prisma/enums';

type StatusEvent = { status: VideoStatus | 'DELETED'; error?: string | null };

function isSettled(status: VideoStatus) {
  return status === 'READY' || status === 'FAILED';
}

// Follows /api/videos/<id>/events until processing settles, then refreshes
// the route so server components re-read the video.
export function useVideoStatus(videoId: string, initial: VideoStatus) {
  const router = useRouter();
  const [state, setState] = useState<{
    status: VideoStatus;
    error: string | null;
  }>({ status: initial, error: null });

  useEffect(() => {
    if (isSettled(initial)) return;

    const source = new EventSource(`/api/videos/${videoId}/events`);
    source.onmessage = (message) => {
      const event = JSON.parse(message.data) as StatusEvent;
      if (event.status === 'DELETED') {
        source.close();
        router.refresh();
        return;
      }
      setState({ status: event.status, error: event.error ?? null });
      if (isSettled(event.status)) {
        source.close();
        router.refresh();
      }
    };
    // The server closes the stream once processing settles; don't let the
    // browser reconnect after that.
    source.onerror = () => source.close();

    return () => source.close();
  }, [videoId, initial, router]);

  return state;
}
