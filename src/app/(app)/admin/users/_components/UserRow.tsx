'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faFloppyDisk,
  faKey,
  faTrash,
  faXmark
} from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition, type FormEvent } from 'react';
import type { UserRole } from '@/generated/prisma/enums';
import type { ActionResult } from '@/lib/action-result';
import type { UserSummary } from '@/lib/dal/users';
import styles from '../../../manage.module.css';

const COLUMNS = 6;

export function UserRow({
  user,
  isSelf,
  setPassword,
  setRole,
  remove
}: {
  user: UserSummary;
  // An admin can't change their own role or delete themselves.
  isSelf: boolean;
  setPassword: (password: string) => Promise<ActionResult>;
  setRole: (role: UserRole) => Promise<ActionResult>;
  remove: () => Promise<ActionResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingPassword, setEditingPassword] = useState(false);

  const run = (write: () => Promise<ActionResult>, onSuccess?: () => void) => {
    setNotice(null);
    startTransition(async () => {
      const result = await write();
      setError(result.ok ? null : result.error);
      if (result.ok) {
        onSuccess?.();
      }
    });
  };

  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password') ?? '');
    if (password !== data.get('confirm')) {
      setError('Passwords don’t match.');
      return;
    }
    run(
      () => setPassword(password),
      () => {
        setEditingPassword(false);
        setNotice('Password updated.');
      }
    );
  }

  function confirmDelete() {
    const videos =
      user.videoCount === 1 ? '1 video' : `${user.videoCount} videos`;
    if (
      !confirm(
        `Delete ${user.email}? Their ${videos} and everything on them will be deleted too. This can’t be undone.`
      )
    ) {
      return;
    }
    run(remove);
  }

  return (
    <>
      <tr>
        <td>
          {user.email}
          {isSelf && <span className={styles.hint}> (you)</span>}
        </td>
        <td>{user.name ?? <span className={styles.hint}>—</span>}</td>
        <td>
          <select
            aria-label={`Role for ${user.email}`}
            value={user.role}
            disabled={pending || isSelf}
            onChange={(event) =>
              run(() => setRole(event.target.value as UserRole))
            }
          >
            <option value="USER">User</option>
            <option value="ADMIN">Admin</option>
          </select>
        </td>
        <td>{user.videoCount}</td>
        {/* UTC, so the server and browser render the same text. */}
        <td>
          <time dateTime={user.createdAt.toISOString()}>
            {user.createdAt.toISOString().slice(0, 10)}
          </time>
        </td>
        <td>
          <div className={styles.rowActions}>
            <button
              type="button"
              disabled={pending}
              aria-expanded={editingPassword}
              onClick={() => {
                setEditingPassword((value) => !value);
                setError(null);
                setNotice(null);
              }}
            >
              <FontAwesomeIcon icon={faKey} /> Set password
            </button>
            <button
              type="button"
              className="danger"
              disabled={pending || isSelf}
              title={isSelf ? 'You can’t delete your own account' : undefined}
              onClick={confirmDelete}
            >
              <FontAwesomeIcon icon={faTrash} /> Delete
            </button>
          </div>
        </td>
      </tr>
      {(editingPassword || error || notice) && (
        <tr className={styles.detailRow}>
          <td colSpan={COLUMNS}>
            {editingPassword && (
              <form onSubmit={submitPassword} className={styles.inline}>
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="New password"
                  aria-label={`New password for ${user.email}`}
                  minLength={8}
                  required
                  autoFocus
                />
                <input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Confirm password"
                  aria-label="Confirm new password"
                  minLength={8}
                  required
                />
                <button type="submit" className="primary" disabled={pending}>
                  <FontAwesomeIcon icon={faFloppyDisk} /> Save
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setEditingPassword(false);
                    setError(null);
                  }}
                >
                  <FontAwesomeIcon icon={faXmark} /> Cancel
                </button>
              </form>
            )}
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className={styles.hint}>
                {notice}
              </p>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
