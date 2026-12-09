'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUserPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import type { UserRole } from '@/generated/prisma/enums';
import type { ActionResult } from '@/lib/action-result';
import type { NewUserInput } from '@/lib/validation';
import styles from '../../admin.module.css';

// Opens a modal form for adding an account with a chosen role.
export function NewUserButton({
  create
}: {
  create: (input: NewUserInput, role: UserRole) => Promise<ActionResult>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function close() {
    dialogRef.current?.close();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const field = (name: string) => String(data.get(name) ?? '');
    if (field('password') !== field('confirm')) {
      setError('Passwords don’t match.');
      return;
    }
    startTransition(async () => {
      const result = await create(
        {
          email: field('email'),
          name: field('name'),
          password: field('password')
        },
        field('role') as UserRole
      );
      setError(result.ok ? null : result.error);
      if (result.ok) close();
    });
  }

  return (
    <>
      <button
        type="button"
        className="primary"
        onClick={() => dialogRef.current?.showModal()}
      >
        <FontAwesomeIcon icon={faUserPlus} /> New user
      </button>
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="new-user-title"
        onClose={() => {
          formRef.current?.reset();
          setError(null);
        }}
      >
        <form ref={formRef} onSubmit={submit} className={styles.form}>
          <h2 id="new-user-title">New user</h2>
          <label className={styles.field}>
            <span>Email</span>
            <input
              name="email"
              type="email"
              autoComplete="off"
              required
              autoFocus
            />
          </label>
          <label className={styles.field}>
            <span>Name (optional)</span>
            <input name="name" autoComplete="off" maxLength={100} />
          </label>
          <label className={styles.field}>
            <span>Password</span>
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <label className={styles.field}>
            <span>Confirm password</span>
            <input
              name="confirm"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <label className={styles.field}>
            <span>Role</span>
            <select name="role" defaultValue="USER">
              <option value="USER">User</option>
              <option value="ADMIN">Admin</option>
            </select>
          </label>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <button type="submit" className="primary" disabled={pending}>
              <FontAwesomeIcon icon={faUserPlus} />{' '}
              {pending ? 'Creating…' : 'Create user'}
            </button>
            <button type="button" disabled={pending} onClick={close}>
              <FontAwesomeIcon icon={faXmark} /> Cancel
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
