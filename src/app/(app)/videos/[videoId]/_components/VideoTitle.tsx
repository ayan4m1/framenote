'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPen } from '@fortawesome/free-solid-svg-icons';
import { useOptimistic, useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/action-result';
import styles from '../video.module.css';

// Click the title to edit it; blur or Enter saves, Escape cancels.
export function VideoTitle({
  title,
  rename
}: {
  title: string;
  rename: (title: string) => Promise<ActionResult>;
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [optimisticTitle, setOptimisticTitle] = useOptimistic(title);
  const [, startTransition] = useTransition();

  function save(value: string) {
    setEditing(false);
    const next = value.trim();
    if (!next || next === optimisticTitle) {
      return;
    }
    setError(null);
    startTransition(async () => {
      setOptimisticTitle(next);
      const result = await rename(next);
      if (!result.ok) {
        setError(result.error);
      }
    });
  }

  return (
    <div className={styles.titleWrap}>
      {editing ? (
        <input
          className={styles.titleInput}
          aria-label="Video title"
          defaultValue={optimisticTitle}
          maxLength={200}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => save(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur();
            }
            if (e.key === 'Escape') {
              // Restore the old title so the blur that follows is a no-op.
              e.currentTarget.value = optimisticTitle;
              e.currentTarget.blur();
            }
          }}
        />
      ) : (
        <h1 className={styles.title}>
          <button
            type="button"
            className={styles.titleButton}
            title="Click to rename"
            onClick={() => setEditing(true)}
          >
            {optimisticTitle}{' '}
            <FontAwesomeIcon icon={faPen} className={styles.titleIcon} />
          </button>
        </h1>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
