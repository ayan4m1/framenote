'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faRotateRight,
  faSpinner,
  faTrash
} from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import type { VideoStatus } from '@/generated/prisma/enums';
import type { ActionResult } from '@/lib/action-result';
import type { AdminVideoSummary } from '@/lib/dal/videos';
import { formatMs } from '@/lib/time';
import { formatBytes } from '@/lib/uploads';
import styles from '../../../manage.module.css';

const COLUMNS = 8;

const STATUS_LABELS: Record<VideoStatus, string> = {
  UPLOADING: 'Uploading',
  PROCESSING: 'Processing',
  READY: 'Ready',
  FAILED: 'Failed'
};

type Action = 'retry' | 'delete';

export function VideoRow({
  video,
  selected,
  disabled,
  toggleSelected,
  retry,
  remove
}: {
  video: AdminVideoSummary;
  selected: boolean;
  // While a bulk delete runs.
  disabled: boolean;
  toggleSelected: () => void;
  retry: () => Promise<ActionResult>;
  remove: () => Promise<ActionResult>;
}) {
  const [rowPending, startTransition] = useTransition();
  const pending = rowPending || disabled;
  const [running, setRunning] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const owner = video.uploader.name ?? video.uploader.email;
  const failure = video.status === 'FAILED' ? video.error : null;

  const run = (action: Action, write: () => Promise<ActionResult>) => {
    setRunning(action);
    startTransition(async () => {
      const result = await write();
      setError(result.ok ? null : result.error);
    });
  };

  function confirmDelete() {
    if (
      !confirm(
        `Delete “${video.title}” uploaded by ${owner}? Its annotations, clips and share links will be deleted too. This can’t be undone.`
      )
    ) {
      return;
    }
    run('delete', remove);
  }

  const icon = (action: Action, idle: typeof faTrash) => {
    const busy = rowPending && running === action;
    return <FontAwesomeIcon icon={busy ? faSpinner : idle} spin={busy} />;
  };

  return (
    <>
      <tr>
        <td className={styles.checkCell}>
          <input
            type="checkbox"
            aria-label={`Select ${video.title}`}
            checked={selected}
            disabled={pending}
            onChange={toggleSelected}
          />
        </td>
        <td>
          <Link href={`/videos/${video.id}`}>{video.title}</Link>
        </td>
        <td title={video.uploader.email}>{owner}</td>
        <td className={video.status === 'FAILED' ? styles.error : undefined}>
          {STATUS_LABELS[video.status]}
        </td>
        <td>
          {video.durationMs === null ? (
            <span className={styles.hint}>—</span>
          ) : (
            formatMs(video.durationMs)
          )}
        </td>
        <td>{formatBytes(video.sizeBytes)}</td>
        {/* UTC, so the server and browser render the same text. */}
        <td>
          <time dateTime={video.createdAt.toISOString()}>
            {video.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
          </time>
        </td>
        <td>
          <div className={styles.rowActions}>
            {video.status === 'FAILED' && (
              <button
                type="button"
                disabled={pending}
                onClick={() => run('retry', retry)}
              >
                {icon('retry', faRotateRight)} Retry
              </button>
            )}
            <button
              type="button"
              className="danger"
              disabled={pending}
              onClick={confirmDelete}
            >
              {icon('delete', faTrash)} Delete
            </button>
          </div>
        </td>
      </tr>
      {(failure || error) && (
        <tr className={styles.detailRow}>
          <td colSpan={COLUMNS}>
            {failure && <p className={styles.hint}>{failure}</p>}
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
