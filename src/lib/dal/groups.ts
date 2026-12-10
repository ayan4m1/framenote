import 'server-only';
import type { CurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { grantableGroupsWhere } from '@/lib/videos';

export async function listGroups() {
  const groups = await prisma.userGroup.findMany({
    select: {
      id: true,
      name: true,
      _count: { select: { users: true, videos: true } }
    },
    orderBy: { name: 'asc' }
  });
  return groups.map(({ _count, ...group }) => ({
    ...group,
    memberCount: _count.users,
    videoCount: _count.videos
  }));
}

export function getGroup(id: number) {
  return prisma.userGroup.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      users: {
        select: { id: true, email: true, name: true },
        orderBy: { email: 'asc' }
      }
    }
  });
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

export type VideoEditorGroup = Awaited<
  ReturnType<typeof listVideoEditorGroups>
>[number];
