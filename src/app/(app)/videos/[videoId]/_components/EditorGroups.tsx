'use client';

import { useOptimistic, useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/action-result';
import type { VideoEditorGroup } from '@/lib/dal/groups';
import styles from '../video.module.css';

// Checkboxes for the groups whose members may edit the video; each change
// saves immediately.
export function EditorGroups({
  groups,
  set
}: {
  groups: VideoEditorGroup[];
  set: (groupId: number, granted: boolean) => Promise<ActionResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useOptimistic(
    groups,
    (state, change: { id: number; granted: boolean }) =>
      state.map((g) => (g.id === change.id ? { ...g, ...change } : g))
  );

  const toggle = (groupId: number, granted: boolean) =>
    startTransition(async () => {
      setShown({ id: groupId, granted });
      const result = await set(groupId, granted);
      setError(result.ok ? null : result.error);
    });

  return (
    <section className={styles.share}>
      <h2>Group editing</h2>
      <p className={styles.hint}>
        Members of the selected groups can edit annotations, pause points, time
        scaling, clips, tags and share links. Only you can delete the video or
        change these groups.
      </p>

      {shown.length === 0 ? (
        <p className={styles.hint}>You aren’t in any groups.</p>
      ) : (
        <ul className={styles.groupList}>
          {shown.map((group) => (
            <li key={group.id}>
              <label>
                <input
                  type="checkbox"
                  checked={group.granted}
                  disabled={pending}
                  onChange={(event) =>
                    toggle(group.id, event.currentTarget.checked)
                  }
                />{' '}
                {group.name}
              </label>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </section>
  );
}
