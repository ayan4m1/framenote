import 'server-only';
import { prisma } from '@/lib/prisma';

export function listTags(ownerId: number) {
  return prisma.tag.findMany({
    where: { ownerId },
    select: { id: true, name: true, _count: { select: { videos: true } } },
    orderBy: { name: 'asc' }
  });
}

export type TagSummary = Awaited<ReturnType<typeof listTags>>[number];
