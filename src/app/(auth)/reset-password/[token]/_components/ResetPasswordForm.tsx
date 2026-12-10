'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faKey } from '@fortawesome/free-solid-svg-icons';
import { useActionState } from 'react';
import { submitPasswordReset, type ResetPasswordState } from '../actions';
import styles from '../../../auth.module.css';

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<ResetPasswordState, FormData>(
    submitPasswordReset,
    {}
  );

  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="token" value={token} />
      <label className={styles.field}>
        <span>New password</span>
        <input
          type="password"
          name="password"
          autoComplete="new-password"
          minLength={8}
          required
          autoFocus
        />
      </label>
      <label className={styles.field}>
        <span>Confirm new password</span>
        <input
          type="password"
          name="confirm"
          autoComplete="new-password"
          minLength={8}
          required
        />
      </label>
      {state.error && (
        <p role="alert" className={styles.error}>
          {state.error}
        </p>
      )}
      <button type="submit" className="primary" disabled={pending}>
        <FontAwesomeIcon icon={faKey} />{' '}
        {pending ? 'Saving…' : 'Set new password'}
      </button>
    </form>
  );
}
