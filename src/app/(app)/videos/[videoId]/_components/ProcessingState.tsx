'use client';

import { useVideoStatus } from '@/features/upload/useVideoStatus';
import type { VideoStatus } from '@/generated/prisma/enums';
import styles from '../video.module.css';

const MESSAGES: Record<VideoStatus, string> = {
  UPLOADING: 'Waiting for the upload to finish…',
  PROCESSING: 'Processing video. This page updates when it’s ready.',
  READY: 'Ready.',
  FAILED: 'Processing failed.'
};

export function ProcessingState({
  videoId,
  status: initial,
  error: initialError
}: {
  videoId: string;
  status: VideoStatus;
  error: string | null;
}) {
  const { status, error } = useVideoStatus(videoId, initial);

  return (
    <div className={styles.message} data-status={status}>
      <p>{MESSAGES[status]}</p>
      {status === 'FAILED' && (error ?? initialError) && (
        <pre className={styles.errorDetail}>{error ?? initialError}</pre>
      )}
    </div>
  );
}
