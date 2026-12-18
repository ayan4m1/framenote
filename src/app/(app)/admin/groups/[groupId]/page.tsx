import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireAdmin } from '@/lib/auth';
import { getGroup, listGroupVideos } from '@/lib/dal/groups';
import {
  addGroupMember,
  deleteGroup,
  removeGroupMember,
  updateGroup
} from '../actions';
import { GroupForm } from '../../../_components/GroupForm';
import { DeleteGroupButton } from '../../../_components/DeleteGroupButton';
import { GroupMembers } from '../../../_components/GroupMembers';
import { GroupVideos } from '../../../_components/GroupVideos';
import { searchUsers } from '../../users/actions';
import styles from '../../../manage.module.css';

export const metadata: Metadata = { title: 'Group · Framenote' };

export default function GroupPage({
  params
}: PageProps<'/admin/groups/[groupId]'>) {
  return (
    <Suspense fallback={<p className={styles.hint}>Loading group…</p>}>
      <GroupDetail params={params} />
    </Suspense>
  );
}

async function GroupDetail({
  params
}: {
  params: PageProps<'/admin/groups/[groupId]'>['params'];
}) {
  await requireAdmin();
  const id = Number((await params).groupId);
  const group = Number.isSafeInteger(id) ? await getGroup(id) : null;
  if (!group) {
    notFound();
  }
  const videos = await listGroupVideos(group.id);

  return (
    <>
      <Link href="/admin/groups" className={styles.back}>
        ← All groups
      </Link>
      <div className={styles.header}>
        <h1>{group.name}</h1>
        <DeleteGroupButton
          noun="group"
          consequence="Its members will lose edit access to videos shared with it."
          action={deleteGroup.bind(null, group.id)}
        />
      </div>

      <section className={styles.section}>
        <h2>Settings</h2>
        <GroupForm group={group} save={updateGroup.bind(null, group.id)} />
      </section>

      <section className={styles.section}>
        <h2>Members ({group.users.length})</h2>
        <GroupMembers
          members={group.users}
          add={addGroupMember.bind(null, group.id)}
          remove={removeGroupMember.bind(null, group.id)}
          suggest={searchUsers}
        />
      </section>

      <GroupVideos videos={videos} />
    </>
  );
}
