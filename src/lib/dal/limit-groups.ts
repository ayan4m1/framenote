import 'server-only';
import { prisma } from '@/lib/prisma';

// Limits become plain numbers (bytes) so they can be passed to client
// components; null means the group uses the application default.
const toBytes = (value: bigint | null) =>
  value === null ? null : Number(value);

export async function listLimitGroups() {
  const groups = await prisma.limitGroup.findMany({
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

export async function getLimitGroup(id: number) {
  const group = await prisma.limitGroup.findUnique({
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
