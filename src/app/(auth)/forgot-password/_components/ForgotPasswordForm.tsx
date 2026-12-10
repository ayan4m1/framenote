'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEnvelope } from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { useActionState } from 'react';
import { requestPasswordReset, type ForgotPasswordState } from '../actions';
import styles from '../../auth.module.css';

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<
    ForgotPasswordState,
    FormData
  >(requestPasswordReset, {});

  if (state.sent) {
    return (
      <>
        <p role="status">
          If an account exists for <strong>{state.email}</strong>, we’ve sent it
          a link to set a new password. The link expires in an hour.
        </p>
        <p className={styles.switch}>
          <Link href="/login">Back to sign in</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <form action={action} className={styles.form}>
        <p className={styles.hint}>
          Enter your account’s email and we’ll send you a link to set a new
          password.
        </p>
        <label className={styles.field}>
          <span>Email</span>
          <input
            type="email"
            name="email"
            autoComplete="username"
            defaultValue={state.email}
            required
            autoFocus
          />
        </label>
        {state.error && (
          <p role="alert" className={styles.error}>
            {state.error}
          </p>
        )}
        <button type="submit" className="primary" disabled={pending}>
          <FontAwesomeIcon icon={faEnvelope} />{' '}
          {pending ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
      <p className={styles.switch}>
        Remembered it? <Link href="/login">Sign in</Link>
      </p>
    </>
  );
}
