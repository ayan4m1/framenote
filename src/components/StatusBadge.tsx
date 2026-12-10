'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck,
  faClock,
  faSpinner,
  faTriangleExclamation,
  type IconDefinition
} from '@fortawesome/free-solid-svg-icons';
import { PHASE_LABELS } from '@/features/upload/progress';
import {
  useVideoStatus,
  type VideoProgress
} from '@/features/upload/useVideoStatus';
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
  status: initial,
  progress
}: {
  videoId: string;
  status: VideoStatus;
  progress?: Partial<VideoProgress>;
}) {
  const { status, error, phase, progressPct } = useVideoStatus(
    videoId,
    initial,
    progress
  );
  // PROCESSING without a phase: waiting for a free ffmpeg slot.
  const queued = status === 'PROCESSING' && !phase;
  const icon = queued ? faClock : ICONS[status];

  let label = LABELS[status];
  if (queued) {
    label = 'Queued…';
  } else if (status === 'PROCESSING' && phase) {
    label = PHASE_LABELS[phase];
    if (progressPct !== null) {
      label += ` ${Math.floor(progressPct)}%`;
    }
  }

  return (
    <span className={styles.wrapper}>
      <span
        className={styles.badge}
        data-status={status}
        title={error ?? undefined}
      >
        <FontAwesomeIcon icon={icon} spin={icon === faSpinner} /> {label}
      </span>
      {status === 'PROCESSING' && progressPct !== null && (
        <progress
          className={styles.bar}
          max={100}
          value={progressPct}
          aria-label="Processing progress"
        />
      )}
    </span>
  );
}
