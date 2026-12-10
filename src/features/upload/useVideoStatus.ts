'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ProcessingPhase, VideoStatus } from '@/generated/prisma/enums';

export type VideoProgress = {
  phase: ProcessingPhase | null;
  progressPct: number | null;
  phaseStartedAt: string | null;
};

type StatusEvent = {
  status: VideoStatus | 'DELETED';
  error?: string | null;
} & Partial<VideoProgress>;

type State = { status: VideoStatus; error: string | null } & VideoProgress;

function isSettled(status: VideoStatus) {
  return status === 'READY' || status === 'FAILED';
}

// Follows /api/videos/<id>/events until processing settles, then refreshes
// the route so server components re-read the video.
export function useVideoStatus(
  videoId: string,
  initial: VideoStatus,
  initialProgress?: Partial<VideoProgress>
) {
  const router = useRouter();
  const [state, setState] = useState<State>({
    status: initial,
    error: null,
    phase: initialProgress?.phase ?? null,
    progressPct: initialProgress?.progressPct ?? null,
    phaseStartedAt: initialProgress?.phaseStartedAt ?? null
  });

  useEffect(() => {
    if (isSettled(initial)) {
      return;
    }

    const source = new EventSource(`/api/videos/${videoId}/events`);
    source.onmessage = (message) => {
      const event = JSON.parse(message.data) as StatusEvent;
      if (event.status === 'DELETED') {
        source.close();
        router.refresh();
        return;
      }
      setState({
        status: event.status,
        error: event.error ?? null,
        phase: event.phase ?? null,
        progressPct: event.progressPct ?? null,
        phaseStartedAt: event.phaseStartedAt ?? null
      });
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
