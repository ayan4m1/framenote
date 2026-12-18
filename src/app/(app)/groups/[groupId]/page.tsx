import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { getMyGroup, listGroupVideos } from '@/lib/dal/groups';
import {
  addGroupMember,
  deleteGroup,
  removeGroupMember,
  updateGroup
} from '../actions';
import { GroupForm } from '../../_components/GroupForm';
import { DeleteGroupButton } from '../../_components/DeleteGroupButton';
import { GroupMembers } from '../../_components/GroupMembers';
import { GroupVideos } from '../../_components/GroupVideos';
import styles from '../../manage.module.css';

export const metadata: Metadata = { title: 'Group · Framenote' };

export default function GroupPage({ params }: PageProps<'/groups/[groupId]'>) {
  return (
    <Suspense fallback={<p className={styles.hint}>Loading group…</p>}>
      <GroupDetail params={params} />
    </Suspense>
  );
}

async function GroupDetail({
  params
}: {
  params: PageProps<'/groups/[groupId]'>['params'];
}) {
  const user = await requireUser();
  const id = Number((await params).groupId);
  const group = Number.isSafeInteger(id) ? await getMyGroup(id, user.id) : null;
  if (!group) {
    notFound();
  }
  // Members see the group read-only; only its owner manages it.
  const isOwner = group.ownerId === user.id;
  const videos = await listGroupVideos(group.id);

  return (
    <>
      <Link href="/groups" className={styles.back}>
        ← All groups
      </Link>
      <div className={styles.header}>
        <h1>{group.name}</h1>
        {isOwner && (
          <DeleteGroupButton
            noun="group"
            consequence="Its members will lose edit access to videos shared with it."
            action={deleteGroup.bind(null, group.id)}
          />
        )}
      </div>

      {isOwner && (
        <section className={styles.section}>
          <h2>Settings</h2>
          <GroupForm group={group} save={updateGroup.bind(null, group.id)} />
        </section>
      )}

      <section className={styles.section}>
        <h2>Members ({group.users.length})</h2>
        {isOwner ? (
          <GroupMembers
            members={group.users}
            ownerId={group.ownerId}
            add={addGroupMember.bind(null, group.id)}
            remove={removeGroupMember.bind(null, group.id)}
          />
        ) : (
          <GroupMembers members={group.users} ownerId={group.ownerId} />
        )}
      </section>

      <GroupVideos videos={videos} />
    </>
  );
}
