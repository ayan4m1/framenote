import 'server-only';
import { prisma } from '@/lib/prisma';

export async function listUsers() {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      createdAt: true,
      _count: { select: { videos: true } }
    },
    orderBy: { email: 'asc' }
  });
  return users.map(({ _count, ...user }) => ({
    ...user,
    videoCount: _count.videos
  }));
}

export type UserSummary = Awaited<ReturnType<typeof listUsers>>[number];
