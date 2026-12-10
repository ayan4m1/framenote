'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUserMinus, faUserPlus } from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition, type FormEvent } from 'react';
import type { ActionResult } from '@/lib/action-result';
import styles from '../manage.module.css';

type Member = { id: number; email: string; name: string | null };

// Shared by the group and limit group pages. Without `add` and `remove` the
// list is read-only. The owner, if given, is labeled and can't be removed.
export function GroupMembers({
  members,
  ownerId,
  add,
  remove
}: {
  members: Member[];
  ownerId?: number | null;
  add?: (email: string) => Promise<ActionResult>;
  remove?: (userId: number) => Promise<ActionResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (write: () => Promise<ActionResult>, onSuccess?: () => void) =>
    startTransition(async () => {
      const result = await write();
      setError(result.ok ? null : result.error);
      if (result.ok) {
        onSuccess?.();
      }
    });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get('email') ?? '');
    if (!add) {
      return;
    }
    run(
      () => add(email),
      () => form.reset()
    );
  }

  return (
    <>
      {add && (
        <form onSubmit={submit} className={styles.inline}>
          <input
            name="email"
            type="email"
            placeholder="user@example.com"
            aria-label="Member email"
            required
          />
          <button type="submit" disabled={pending}>
            <FontAwesomeIcon icon={faUserPlus} /> Add member
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {members.length === 0 ? (
        <p className={styles.hint}>No members yet.</p>
      ) : (
        <ul className={styles.members}>
          {members.map((member) => (
            <li key={member.id}>
              <span>
                {member.name && <strong>{member.name}</strong>}{' '}
                <span className={styles.hint}>{member.email}</span>
                {member.id === ownerId && (
                  <span className={styles.hint}> · Owner</span>
                )}
              </span>
              {remove && member.id !== ownerId && (
                <button
                  type="button"
                  className="danger"
                  disabled={pending}
                  onClick={() => run(() => remove(member.id))}
                >
                  <FontAwesomeIcon icon={faUserMinus} /> Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
