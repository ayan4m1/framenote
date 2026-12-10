'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faRotateRight, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { useEffect, useState, useTransition } from 'react';
import { etaMs, formatEta, PHASE_LABELS } from '@/features/upload/progress';
import {
  useVideoStatus,
  type VideoProgress
} from '@/features/upload/useVideoStatus';
import type { VideoStatus } from '@/generated/prisma/enums';
import type { ActionResult } from '@/lib/action-result';
import styles from '../video.module.css';

const MESSAGES: Record<VideoStatus, string> = {
  UPLOADING: 'Waiting for the upload to finish…',
  PROCESSING: 'Processing video.',
  READY: 'Ready.',
  FAILED: 'Processing failed.'
};

export function ProcessingState({
  videoId,
  status: initial,
  error: initialError,
  progress,
  retry
}: {
  videoId: string;
  status: VideoStatus;
  error: string | null;
  progress: VideoProgress;
  retry: () => Promise<ActionResult>;
}) {
  const { status, error, phase, progressPct, phaseStartedAt } = useVideoStatus(
    videoId,
    initial,
    progress
  );
  const [pending, startTransition] = useTransition();
  const [retryError, setRetryError] = useState<string | null>(null);

  // Re-render every few seconds so the ETA counts down between events.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (status !== 'PROCESSING') {
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, [status]);
  const eta =
    status === 'PROCESSING' ? etaMs(progressPct, phaseStartedAt, now) : null;
  const detail = error ?? initialError;

  return (
    <div className={styles.message} data-status={status}>
      <p>{MESSAGES[status]}</p>
      {status === 'PROCESSING' && (
        <div className={styles.progress}>
          <p className={styles.progressLabel}>
            {phase ? PHASE_LABELS[phase] : 'Queued, waiting for the worker…'}
            {progressPct !== null && ` · ${Math.floor(progressPct)}%`}
            {eta !== null && ` · ${formatEta(eta)}`}
          </p>
          {phase && (
            <progress
              className={styles.progressBar}
              max={100}
              // Indeterminate when the phase has no measurable progress.
              value={progressPct ?? undefined}
              aria-label="Processing progress"
            />
          )}
        </div>
      )}
      {status === 'FAILED' && (
        <>
          {detail && <pre className={styles.errorDetail}>{detail}</pre>}
          <div>
            <button
              type="button"
              className="primary"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  setRetryError(null);
                  const result = await retry();
                  if (!result.ok) {
                    setRetryError(result.error);
                  }
                })
              }
            >
              <FontAwesomeIcon
                icon={pending ? faSpinner : faRotateRight}
                spin={pending}
              />{' '}
              {pending ? 'Retrying…' : 'Retry processing'}
            </button>
          </div>
          {retryError && <p role="alert">{retryError}</p>}
        </>
      )}
    </div>
  );
}
