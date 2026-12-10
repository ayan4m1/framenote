import 'server-only';
import type { CurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { grantableGroupsWhere } from '@/lib/videos';

// Limits become plain numbers (bytes) so they can be passed to client
// components; null means the group uses the application default.
const toBytes = (value: bigint | null) =>
  value === null ? null : Number(value);

export async function listGroups() {
  const groups = await prisma.userGroup.findMany({
    select: {
      id: true,
      name: true,
      maxUploadSize: true,
      maxTotalUploadSize: true,
      _count: { select: { users: true } }
    },
    orderBy: { name: 'asc' }
  });
  return groups.map(({ _count, ...group }) => ({
    ...group,
    maxUploadSize: toBytes(group.maxUploadSize),
    maxTotalUploadSize: toBytes(group.maxTotalUploadSize),
    memberCount: _count.users
  }));
}

export async function getGroup(id: number) {
  const group = await prisma.userGroup.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      maxUploadSize: true,
      maxTotalUploadSize: true,
      users: {
        select: { id: true, email: true, name: true },
        orderBy: { email: 'asc' }
      }
    }
  });
  return (
    group && {
      ...group,
      maxUploadSize: toBytes(group.maxUploadSize),
      maxTotalUploadSize: toBytes(group.maxTotalUploadSize)
    }
  );
}

// Groups the uploader can let edit a video, plus any already granted (which
// they can only revoke).
export async function listVideoEditorGroups(
  videoId: string,
  user: CurrentUser
) {
  // Admins can grant any group. Prisma treats an empty `{}` inside OR as
  // matching nothing, so skip the filter rather than OR-ing with it.
  const granted = { videos: { some: { id: videoId } } };
  const groups = await prisma.userGroup.findMany({
    where:
      user.role === 'ADMIN'
        ? undefined
        : { OR: [grantableGroupsWhere(user), granted] },
    select: {
      id: true,
      name: true,
      _count: { select: { videos: { where: { id: videoId } } } }
    },
    orderBy: { name: 'asc' }
  });
  return groups.map(({ _count, ...group }) => ({
    ...group,
    granted: _count.videos > 0
  }));
}

export type GroupSummary = Awaited<ReturnType<typeof listGroups>>[number];
export type GroupMember = NonNullable<
  Awaited<ReturnType<typeof getGroup>>
>['users'][number];
export type VideoEditorGroup = Awaited<
  ReturnType<typeof listVideoEditorGroups>
>[number];
