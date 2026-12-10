'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFloppyDisk, faPlus } from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition, type FormEvent } from 'react';
import type { ActionResult } from '@/lib/action-result';
import type { UserGroupInput } from '@/lib/validation';
import styles from '../manage.module.css';

export function GroupForm({
  group,
  save
}: {
  // Omitted when creating a group.
  group?: { name: string };
  save: (input: UserGroupInput) => Promise<ActionResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaved(false);
    startTransition(async () => {
      const result = await save({ name: String(data.get('name') ?? '') });
      setError(result.ok ? null : result.error);
      if (!result.ok) {
        return;
      }
      if (group) {
        setSaved(true);
      } else {
        form.reset();
      }
    });
  }

  return (
    <form onSubmit={submit} className={styles.form}>
      <div className={styles.fields}>
        <label className={styles.field}>
          <span>Name</span>
          <input
            name="name"
            defaultValue={group?.name}
            maxLength={100}
            required
          />
        </label>
      </div>
      <p className={styles.hint}>
        Members can share their videos with the group, letting the other members
        edit them.
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className="primary" disabled={pending}>
          <FontAwesomeIcon icon={group ? faFloppyDisk : faPlus} />{' '}
          {group ? 'Save' : 'Create group'}
        </button>
        {saved && !pending && <span className={styles.hint}>Saved</span>}
      </div>
    </form>
  );
}
