'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTag, faTrash, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useId, useState, useTransition } from 'react';
import { VideoCard } from '@/components/VideoCard';
import type { ActionResult } from '@/lib/action-result';
import type { TagSummary } from '@/lib/dal/tags';
import type { VideoSummary } from '@/lib/dal/videos';
import styles from '../library.module.css';

// The library's cards with multi-select and a toolbar for bulk actions.
export function LibraryGrid({
  videos,
  tags,
  actions
}: {
  videos: VideoSummary[];
  tags: TagSummary[];
  actions: {
    remove: (ids: string[]) => Promise<ActionResult>;
    tag: (ids: string[], name: string) => Promise<ActionResult>;
    untag: (ids: string[], tagId: number) => Promise<ActionResult>;
  };
}) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [tagName, setTagName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const datalistId = useId();

  // Videos that left the view (deleted or filtered out) drop out of the
  // selection.
  const selected = videos.filter((v) => picked.has(v.id));
  const ids = selected.map((v) => v.id);
  const allSelected = selected.length === videos.length;
  // Tags at least one selected video has, for "Remove tag".
  const selectedTags = new Map(
    selected.flatMap((v) => v.tags.map(({ tag }) => [tag.id, tag] as const))
  );

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  function run(action: () => Promise<ActionResult>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        after?.();
      } else {
        setError(result.error);
      }
    });
  }

  function remove() {
    const count = selected.length;
    const noun = count === 1 ? 'this video' : `these ${count} videos`;
    if (!confirm(`Delete ${noun} and all of their annotations?`)) {
      return;
    }
    run(
      () => actions.remove(ids),
      () => setPicked(new Set())
    );
  }

  return (
    <>
      {selected.length > 0 && (
        <div
          className={styles.toolbar}
          role="toolbar"
          aria-label="Bulk actions"
        >
          <span className={styles.toolbarCount}>
            {selected.length} selected
          </span>
          <button
            type="button"
            onClick={() =>
              setPicked(new Set(allSelected ? [] : videos.map((v) => v.id)))
            }
          >
            {allSelected ? 'Select none' : `Select all ${videos.length}`}
          </button>
          <form
            className={styles.toolbarForm}
            onSubmit={(e) => {
              e.preventDefault();
              const name = tagName.trim();
              if (!name) {
                return;
              }
              run(
                () => actions.tag(ids, name),
                () => setTagName('')
              );
            }}
          >
            <input
              aria-label="Tag name"
              placeholder="Tag"
              list={datalistId}
              maxLength={40}
              value={tagName}
              onChange={(e) => setTagName(e.currentTarget.value)}
            />
            <datalist id={datalistId}>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.name} />
              ))}
            </datalist>
            <button type="submit" disabled={pending || !tagName.trim()}>
              <FontAwesomeIcon icon={faTag} /> Add tag
            </button>
          </form>
          {selectedTags.size > 0 && (
            <select
              aria-label="Remove tag"
              value=""
              disabled={pending}
              onChange={(e) => {
                const tagId = Number(e.currentTarget.value);
                if (tagId) {
                  run(() => actions.untag(ids, tagId));
                }
              }}
            >
              <option value="">Remove tag…</option>
              {[...selectedTags.values()].map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            className="danger"
            disabled={pending}
            onClick={remove}
          >
            <FontAwesomeIcon icon={faTrash} /> Delete
          </button>
          <button
            type="button"
            className={styles.toolbarDismiss}
            aria-label="Clear selection"
            onClick={() => setPicked(new Set())}
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
          {error && (
            <span role="alert" className={styles.toolbarError}>
              {error}
            </span>
          )}
        </div>
      )}
      <ul
        className={styles.grid}
        data-selecting={selected.length > 0 || undefined}
        data-pending={pending || undefined}
      >
        {videos.map((video) => (
          <li key={video.id}>
            <VideoCard
              video={video}
              selected={picked.has(video.id)}
              onToggleSelect={() => toggle(video.id)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
