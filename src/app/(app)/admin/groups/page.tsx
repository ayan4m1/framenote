import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { requireAdmin } from '@/lib/auth';
import { listGroups } from '@/lib/dal/groups';
import {
  formatBytes,
  maxUploadSize,
  maxUserUploadSize,
  uploadSizeCap
} from '@/lib/uploads';
import { createGroup } from './actions';
import { GroupForm } from './_components/GroupForm';
import appStyles from '../../app.module.css';
import styles from '../admin.module.css';

export const metadata: Metadata = { title: 'Groups · Framenote' };

export default function GroupsPage() {
  return (
    <Suspense fallback={<p className={styles.hint}>Loading groups…</p>}>
      <Groups />
    </Suspense>
  );
}

const formatLimit = (bytes: number | null) =>
  bytes === null ? 'Default' : formatBytes(bytes);

async function Groups() {
  await requireAdmin();
  const groups = await listGroups();
  const defaults = {
    perFile: maxUploadSize(),
    total: maxUserUploadSize(),
    cap: uploadSizeCap()
  };

  return (
    <>
      <h1 className={appStyles.heading}>Groups</h1>

      <div className={styles.workspace}>
        <section className={styles.section}>
          {groups.length === 0 ? (
            <p className={styles.hint}>
              No groups yet. Every user has the default limits:{' '}
              {formatBytes(defaults.perFile)} per file and{' '}
              {formatBytes(defaults.total)} in total.
            </p>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Per-file limit</th>
                    <th>Total limit</th>
                    <th>Members</th>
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
                      <td>{formatLimit(group.maxUploadSize)}</td>
                      <td>{formatLimit(group.maxTotalUploadSize)}</td>
                      <td>{group.memberCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className={styles.sidebar}>
          <h2>New group</h2>
          <GroupForm defaults={defaults} save={createGroup} />
        </aside>
      </div>
    </>
  );
}
