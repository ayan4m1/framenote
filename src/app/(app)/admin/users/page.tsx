import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireAdmin } from '@/lib/auth';
import { listUsers } from '@/lib/dal/users';
import {
  createUser,
  deleteUser,
  setUserPassword,
  setUserRole
} from './actions';
import { NewUserButton } from './_components/NewUserButton';
import { UsersTable } from './_components/UsersTable';
import appStyles from '../../app.module.css';
import styles from '../admin.module.css';

export const metadata: Metadata = { title: 'Users · Framenote' };

export default function UsersPage() {
  return (
    <Suspense fallback={<p className={styles.hint}>Loading users…</p>}>
      <Users />
    </Suspense>
  );
}

async function Users() {
  const admin = await requireAdmin();
  const users = await listUsers();

  return (
    <>
      <div className={styles.header}>
        <h1 className={appStyles.heading}>Users</h1>
        <NewUserButton create={createUser} />
      </div>

      <section className={styles.section}>
        <UsersTable
          users={users}
          selfId={admin.id}
          setPassword={setUserPassword}
          setRole={setUserRole}
          remove={deleteUser}
        />
      </section>
    </>
  );
}
