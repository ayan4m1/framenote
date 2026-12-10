import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { requireAdmin } from '@/lib/auth';
import { listLimitGroups } from '@/lib/dal/limit-groups';
import {
  formatBytes,
  maxUploadSize,
  maxUserUploadSize,
  uploadSizeCap
} from '@/lib/uploads';
import { createLimitGroup } from './actions';
import { LimitGroupForm } from './_components/LimitGroupForm';
import appStyles from '../../app.module.css';
import styles from '../../manage.module.css';

export const metadata: Metadata = { title: 'Limit Groups · Framenote' };

export default function LimitGroupsPage() {
  return (
    <Suspense fallback={<p className={styles.hint}>Loading limit groups…</p>}>
      <LimitGroups />
    </Suspense>
  );
}

const formatLimit = (bytes: number | null) =>
  bytes === null ? 'Default' : formatBytes(bytes);

async function LimitGroups() {
  await requireAdmin();
  const groups = await listLimitGroups();
  const defaults = {
    perFile: maxUploadSize(),
    total: maxUserUploadSize(),
    cap: uploadSizeCap()
  };

  return (
    <>
      <h1 className={appStyles.heading}>Limit Groups</h1>

      <section className={styles.section}>
        {groups.length === 0 ? (
          <p className={styles.hint}>
            No limit groups yet. Every user has the default limits:{' '}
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
                      <Link href={`/admin/limit-groups/${group.id}`}>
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

      <section className={styles.section}>
        <h2>New limit group</h2>
        <LimitGroupForm defaults={defaults} save={createLimitGroup} />
      </section>
    </>
  );
}
