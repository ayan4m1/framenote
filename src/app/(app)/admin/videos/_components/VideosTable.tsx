'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner, faTrash } from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/action-result';
import type { AdminVideoSummary } from '@/lib/dal/videos';
import { VideoRow } from './VideoRow';
import styles from '../../../manage.module.css';

export function VideosTable({
  videos,
  retry,
  remove,
  removeSelected
}: {
  videos: AdminVideoSummary[];
  retry: (videoId: string) => Promise<ActionResult>;
  remove: (videoId: string) => Promise<ActionResult>;
  removeSelected: (videoIds: string[]) => Promise<ActionResult>;
}) {
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Only rows on screen count, so ids left over from another page, a filter
  // change or a deleted video are never sent.
  const selected = videos.filter((video) => checked.has(video.id));
  const allSelected = selected.length === videos.length;

  function toggle(videoId: string) {
    setChecked((current) => {
      const next = new Set(current);
      if (!next.delete(videoId)) {
        next.add(videoId);
      }
      return next;
    });
  }

  function toggleAll() {
    setChecked(
      allSelected ? new Set() : new Set(videos.map((video) => video.id))
    );
  }

  function confirmDeleteSelected() {
    const count =
      selected.length === 1 ? '1 video' : `${selected.length} videos`;
    if (
      !confirm(
        `Delete ${count}? Their annotations, clips and share links will be deleted too. This can’t be undone.`
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await removeSelected(selected.map((video) => video.id));
      setError(result.ok ? null : result.error);
      if (result.ok) {
        setChecked(new Set());
      }
    });
  }

  return (
    <>
      <div className={styles.bulkActions}>
        {error && (
          <span role="alert" className={styles.error}>
            {error}
          </span>
        )}
        {selected.length > 0 && (
          <span className={styles.hint}>{selected.length} selected</span>
        )}
        <button
          type="button"
          className="danger"
          disabled={pending || selected.length === 0}
          onClick={confirmDeleteSelected}
        >
          <FontAwesomeIcon
            icon={pending ? faSpinner : faTrash}
            spin={pending}
          />{' '}
          Delete All
        </button>
      </div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.checkCell}>
                <input
                  type="checkbox"
                  aria-label="Select all videos on this page"
                  checked={allSelected}
                  ref={(input) => {
                    if (input) {
                      input.indeterminate = selected.length > 0 && !allSelected;
                    }
                  }}
                  disabled={pending}
                  onChange={toggleAll}
                />
              </th>
              <th>Name</th>
              <th>Owner</th>
              <th>Status</th>
              <th>Duration</th>
              <th>Size</th>
              <th>Uploaded</th>
              <th>
                <span className={styles.visuallyHidden}>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {videos.map((video) => (
              <VideoRow
                key={video.id}
                video={video}
                selected={checked.has(video.id)}
                disabled={pending}
                toggleSelected={() => toggle(video.id)}
                retry={() => retry(video.id)}
                remove={() => remove(video.id)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
