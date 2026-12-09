'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faRightToBracket } from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { useActionState } from 'react';
import { useSearchParams } from 'next/navigation';
import { login, type LoginState } from '../actions';
import styles from '../../auth.module.css';

export function LoginForm() {
  const next = useSearchParams().get('next') ?? '/';
  const [state, action, pending] = useActionState<LoginState, FormData>(
    login,
    {}
  );

  return (
    <>
      <form action={action} className={styles.form}>
        <input type="hidden" name="next" value={next} />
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
          <span>Password</span>
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
        </label>
        <Link href="/forgot-password" className={styles.forgot}>
          Forgot password?
        </Link>
        {state.error && (
          <p role="alert" className={styles.error}>
            {state.error}
          </p>
        )}
        <button type="submit" className="primary" disabled={pending}>
          <FontAwesomeIcon icon={faRightToBracket} />{' '}
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className={styles.switch}>
        No account? <Link href="/signup">Create one</Link>
      </p>
    </>
  );
}
