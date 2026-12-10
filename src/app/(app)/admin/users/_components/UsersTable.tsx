'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons';
import { useDeferredValue, useState } from 'react';
import type { UserRole } from '@/generated/prisma/enums';
import type { ActionResult } from '@/lib/action-result';
import type { UserSummary } from '@/lib/dal/users';
import { UserRow } from './UserRow';
import styles from '../../../manage.module.css';

export function UsersTable({
  users,
  selfId,
  setPassword,
  setRole,
  remove
}: {
  users: UserSummary[];
  selfId: number;
  setPassword: (userId: number, password: string) => Promise<ActionResult>;
  setRole: (userId: number, role: UserRole) => Promise<ActionResult>;
  remove: (userId: number) => Promise<ActionResult>;
}) {
  const [query, setQuery] = useState('');
  const needle = useDeferredValue(query).trim().toLowerCase();
  // Emails are stored lowercased (see emailInput).
  const visible = needle
    ? users.filter((user) => user.email.includes(needle))
    : users;

  return (
    <>
      <label className={styles.search}>
        <FontAwesomeIcon icon={faMagnifyingGlass} />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter by email"
          aria-label="Filter users by email"
        />
      </label>
      {visible.length === 0 ? (
        <p className={styles.hint}>No users match “{query.trim()}”.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Email</th>
                <th>Name</th>
                <th>Role</th>
                <th>Videos</th>
                <th>Joined</th>
                <th>
                  <span className={styles.visuallyHidden}>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((user) => (
                <UserRow
                  key={user.id}
                  user={user}
                  isSelf={user.id === selfId}
                  setPassword={(password) => setPassword(user.id, password)}
                  setRole={(role) => setRole(user.id, role)}
                  remove={() => remove(user.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {needle && visible.length > 0 && (
        <p className={styles.hint}>
          Showing {visible.length} of {users.length} users.
        </p>
      )}
    </>
  );
}
