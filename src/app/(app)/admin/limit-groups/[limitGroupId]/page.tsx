import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireAdmin } from '@/lib/auth';
import { getLimitGroup } from '@/lib/dal/limit-groups';
import { maxUploadSize, maxUserUploadSize, uploadSizeCap } from '@/lib/uploads';
import {
  addLimitGroupMember,
  deleteLimitGroup,
  removeLimitGroupMember,
  updateLimitGroup
} from '../actions';
import { LimitGroupForm } from '../_components/LimitGroupForm';
import { DeleteGroupButton } from '../../../_components/DeleteGroupButton';
import { GroupMembers } from '../../../_components/GroupMembers';
import { searchUsers } from '../../users/actions';
import styles from '../../../manage.module.css';

export const metadata: Metadata = { title: 'Limit Group · Framenote' };

export default function LimitGroupPage({
  params
}: PageProps<'/admin/limit-groups/[limitGroupId]'>) {
  return (
    <Suspense fallback={<p className={styles.hint}>Loading limit group…</p>}>
      <LimitGroupDetail params={params} />
    </Suspense>
  );
}

async function LimitGroupDetail({
  params
}: {
  params: PageProps<'/admin/limit-groups/[limitGroupId]'>['params'];
}) {
  await requireAdmin();
  const id = Number((await params).limitGroupId);
  const group = Number.isSafeInteger(id) ? await getLimitGroup(id) : null;
  if (!group) {
    notFound();
  }

  return (
    <>
      <Link href="/admin/limit-groups" className={styles.back}>
        ← All limit groups
      </Link>
      <div className={styles.header}>
        <h1>{group.name}</h1>
        <DeleteGroupButton
          noun="limit group"
          consequence="Its members may be unable to upload videos as a result!"
          action={deleteLimitGroup.bind(null, group.id)}
        />
      </div>

      <section className={styles.section}>
        <h2>Settings</h2>
        <LimitGroupForm
          group={group}
          defaults={{
            perFile: maxUploadSize(),
            total: maxUserUploadSize(),
            cap: uploadSizeCap()
          }}
          save={updateLimitGroup.bind(null, group.id)}
        />
      </section>

      <section className={styles.section}>
        <h2>Members ({group.users.length})</h2>
        <GroupMembers
          members={group.users}
          add={addLimitGroupMember.bind(null, group.id)}
          remove={removeLimitGroupMember.bind(null, group.id)}
          suggest={searchUsers}
        />
      </section>
    </>
  );
}
