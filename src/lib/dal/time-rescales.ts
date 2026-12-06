import 'server-only';
import { prisma } from '@/lib/prisma';
import type { TimeRescale } from '@/features/time-rescales/types';

export function listTimeRescales(videoId: string): Promise<TimeRescale[]> {
  return prisma.videoTimeRescale.findMany({
    where: { videoId },
    select: { id: true, startMs: true, endMs: true, factor: true },
    orderBy: { startMs: 'asc' }
  });
}
