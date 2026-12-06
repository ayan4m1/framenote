'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUserPlus } from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { useActionState } from 'react';
import { signup, type SignupState } from '../actions';
import styles from '../../auth.module.css';

export function SignupForm() {
  const [state, action, pending] = useActionState<SignupState, FormData>(
    signup,
    {}
  );

  return (
    <>
      <form action={action} className={styles.form}>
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
        <label className={styles.field}>
          <span>Name (optional)</span>
          <input
            type="text"
            name="name"
            autoComplete="name"
            maxLength={100}
            defaultValue={state.name}
          />
        </label>
        <label className={styles.field}>
          <span>Password</span>
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Confirm password</span>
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
          <FontAwesomeIcon icon={faUserPlus} />{' '}
          {pending ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className={styles.switch}>
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </>
  );
}
