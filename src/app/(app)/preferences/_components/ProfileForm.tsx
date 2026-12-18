'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFloppyDisk } from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition, type FormEvent } from 'react';
import type { ActionResult } from '@/lib/action-result';
import styles from '../../manage.module.css';

export function ProfileForm({
  user,
  save
}: {
  user: { email: string; name: string | null };
  save: (name: string) => Promise<ActionResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaved(false);
    startTransition(async () => {
      const result = await save(String(data.get('name') ?? ''));
      setError(result.ok ? null : result.error);
      setSaved(result.ok);
    });
  }

  return (
    <form onSubmit={submit} className={styles.form}>
      <div className={styles.stackedFields}>
        <label className={styles.field}>
          <span>Name</span>
          <input
            name="name"
            defaultValue={user.name ?? ''}
            maxLength={100}
            autoComplete="name"
          />
        </label>
        <label className={styles.field}>
          <span>Email</span>
          <input type="email" value={user.email} disabled />
        </label>
      </div>
      <p className={styles.hint}>
        Your name is shown to other people instead of your email; leave it blank
        to use your email. Your email can’t be changed.
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className="primary" disabled={pending}>
          <FontAwesomeIcon icon={faFloppyDisk} /> Save
        </button>
        {saved && !pending && <span className={styles.hint}>Saved</span>}
      </div>
    </form>
  );
}
