import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { requireAdmin } from '@/lib/auth';
import { listGroups } from '@/lib/dal/groups';
import { createGroup } from './actions';
import { GroupForm } from '../../_components/GroupForm';
import appStyles from '../../app.module.css';
import styles from '../../manage.module.css';

export const metadata: Metadata = { title: 'Groups · Framenote' };

export default function GroupsPage() {
  return (
    <Suspense fallback={<p className={styles.hint}>Loading groups…</p>}>
      <Groups />
    </Suspense>
  );
}

async function Groups() {
  await requireAdmin();
  const groups = await listGroups();

  return (
    <>
      <h1 className={appStyles.heading}>Groups</h1>

      <section className={styles.section}>
        {groups.length === 0 ? (
          <p className={styles.hint}>No groups yet.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Members</th>
                  <th>Shared videos</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => (
                  <tr key={group.id}>
                    <td>
                      <Link href={`/admin/groups/${group.id}`}>
                        {group.name}
                      </Link>
                    </td>
                    <td>{group.memberCount}</td>
                    <td>{group.videoCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={styles.section}>
        <h2>New group</h2>
        <GroupForm save={createGroup} />
      </section>
    </>
  );
}
