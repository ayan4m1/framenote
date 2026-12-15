import 'server-only';
import { prisma } from '@/lib/prisma';
import { drawingUrl } from '@/lib/media';
import type { Drawing } from '@/features/drawings/types';

export async function listDrawings(videoId: string): Promise<Drawing[]> {
  const drawings = await prisma.videoDrawing.findMany({
    where: { videoId },
    select: { id: true, startMs: true, endMs: true, color: true, path: true },
    orderBy: [{ startMs: 'asc' }, { id: 'asc' }]
  });
  return drawings.map(({ path, ...drawing }) => ({
    ...drawing,
    url: drawingUrl(path)
  }));
}
