import 'server-only';
import { prisma } from '@/lib/prisma';
import type { Annotation } from '@/features/annotations/types';

export function listAnnotations(videoId: string): Promise<Annotation[]> {
  return prisma.videoAnnotation.findMany({
    where: { videoId },
    select: {
      id: true,
      startMs: true,
      endMs: true,
      x: true,
      y: true,
      width: true,
      height: true,
      note: true,
      color: true
    },
    orderBy: [{ startMs: 'asc' }, { id: 'asc' }]
  });
}
