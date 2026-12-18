'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faKey } from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition, type FormEvent } from 'react';
import type { ActionResult } from '@/lib/action-result';
import styles from '../../manage.module.css';

export function PasswordForm({
  save
}: {
  save: (current: string, next: string) => Promise<ActionResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const next = String(data.get('password') ?? '');
    setSaved(false);
    if (next !== data.get('confirm')) {
      setError('Passwords don’t match.');
      return;
    }
    startTransition(async () => {
      const result = await save(String(data.get('current') ?? ''), next);
      setError(result.ok ? null : result.error);
      if (result.ok) {
        setSaved(true);
        form.reset();
      }
    });
  }

  return (
    <form onSubmit={submit} className={styles.form}>
      <div className={styles.stackedFields}>
        <label className={styles.field}>
          <span>Current password</span>
          <input
            name="current"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <label className={styles.field}>
          <span>New password</span>
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Confirm new password</span>
          <input
            name="confirm"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className="primary" disabled={pending}>
          <FontAwesomeIcon icon={faKey} /> Change password
        </button>
        {saved && !pending && (
          <span className={styles.hint}>Password changed</span>
        )}
      </div>
    </form>
  );
}
