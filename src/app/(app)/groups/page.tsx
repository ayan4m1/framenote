import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { listMyGroups } from '@/lib/dal/groups';
import { createGroup } from './actions';
import { GroupForm } from '../_components/GroupForm';
import appStyles from '../app.module.css';
import styles from '../manage.module.css';

export const metadata: Metadata = { title: 'Groups · Framenote' };

export default function GroupsPage() {
  return (
    <Suspense fallback={<p className={styles.hint}>Loading groups…</p>}>
      <Groups />
    </Suspense>
  );
}

async function Groups() {
  const user = await requireUser();
  const groups = await listMyGroups(user.id);

  return (
    <>
      <h1 className={appStyles.heading}>Groups</h1>

      <section className={styles.section}>
        {groups.length === 0 ? (
          <p className={styles.hint}>
            You aren’t in any groups yet. Create one to share videos with other
            people for editing.
          </p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Owner</th>
                  <th>Members</th>
                  <th>Shared videos</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => (
                  <tr key={group.id}>
                    <td>
                      <Link href={`/groups/${group.id}`}>{group.name}</Link>
                    </td>
                    <td>
                      {group.ownerId === user.id
                        ? 'You'
                        : (group.owner?.name ?? group.owner?.email ?? 'Admin')}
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
