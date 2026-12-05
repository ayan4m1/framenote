'use client';

import { useVideoStatus } from '@/features/upload/useVideoStatus';
import type { VideoStatus } from '@/generated/prisma/enums';
import styles from './StatusBadge.module.css';

const LABELS: Record<VideoStatus, string> = {
  UPLOADING: 'Uploading…',
  PROCESSING: 'Processing…',
  READY: 'Ready',
  FAILED: 'Processing failed'
};

// Live status for a video that isn't READY yet; refreshes the page once the
// worker finishes so the poster/player can render.
export function StatusBadge({
  videoId,
  status: initial
}: {
  videoId: string;
  status: VideoStatus;
}) {
  const { status, error } = useVideoStatus(videoId, initial);

  return (
    <span
      className={styles.badge}
      data-status={status}
      title={error ?? undefined}
    >
      {LABELS[status]}
    </span>
  );
}
