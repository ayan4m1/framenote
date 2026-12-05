import 'server-only';
import { prisma } from '@/lib/prisma';
import type { PausePoint } from '@/features/pause-points/types';

export function listPausePoints(videoId: string): Promise<PausePoint[]> {
  return prisma.videoPausePoint.findMany({
    where: { videoId },
    select: { id: true, atMs: true },
    orderBy: { atMs: 'asc' }
  });
}
