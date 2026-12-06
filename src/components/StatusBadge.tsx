'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck,
  faSpinner,
  faTriangleExclamation,
  type IconDefinition
} from '@fortawesome/free-solid-svg-icons';
import { useVideoStatus } from '@/features/upload/useVideoStatus';
import type { VideoStatus } from '@/generated/prisma/enums';
import styles from './StatusBadge.module.css';

const LABELS: Record<VideoStatus, string> = {
  UPLOADING: 'Uploading…',
  PROCESSING: 'Processing…',
  READY: 'Ready',
  FAILED: 'Processing failed'
};

const ICONS: Record<VideoStatus, IconDefinition> = {
  UPLOADING: faSpinner,
  PROCESSING: faSpinner,
  READY: faCheck,
  FAILED: faTriangleExclamation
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
      <FontAwesomeIcon
        icon={ICONS[status]}
        spin={ICONS[status] === faSpinner}
      />{' '}
      {LABELS[status]}
    </span>
  );
}
