'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import { useId, useState, useTransition } from 'react';
import { TagChips, type TagChip } from '@/components/TagChips';
import type { ActionResult } from '@/lib/action-result';
import styles from '../video.module.css';

// The video's tags, with a field to add one (existing tags are suggested)
// when `add` is given.
export function VideoTags({
  tags,
  allTags,
  add,
  remove
}: {
  tags: TagChip[];
  allTags: TagChip[];
  add?: (name: string) => Promise<ActionResult>;
  remove: (tagId: number) => Promise<ActionResult>;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const datalistId = useId();
  const suggestions = allTags.filter(
    (t) => !tags.some((own) => own.id === t.id)
  );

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

  return (
    <div className={styles.tags}>
      <TagChips
        tags={tags}
        disabled={pending}
        onRemove={(tag) => run(() => remove(tag.id))}
      />
      {add && (
        <form
          className={styles.tagForm}
          onSubmit={(e) => {
            e.preventDefault();
            const value = name.trim();
            if (!value) {
              return;
            }
            run(
              () => add(value),
              () => setName('')
            );
          }}
        >
          <input
            aria-label="Add tag"
            placeholder="Add tag"
            list={datalistId}
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />
          <datalist id={datalistId}>
            {suggestions.map((tag) => (
              <option key={tag.id} value={tag.name} />
            ))}
          </datalist>
          <button
            type="submit"
            aria-label="Add tag"
            disabled={pending || !name.trim()}
          >
            <FontAwesomeIcon icon={faPlus} />
          </button>
        </form>
      )}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
