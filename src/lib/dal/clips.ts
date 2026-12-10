import 'server-only';
import { prisma } from '@/lib/prisma';
import { clipOptions } from '@/lib/validation';
import { activeShareLinkWhere, shareLinkSelect } from './videos';

export async function listClips(videoId: string) {
  const clips = await prisma.videoClip.findMany({
    where: { videoId },
    select: {
      id: true,
      startMs: true,
      endMs: true,
      options: true,
      status: true,
      durationMs: true,
      sizeBytes: true,
      error: true,
      createdAt: true,
      shareLinks: {
        where: activeShareLinkWhere(),
        select: shareLinkSelect,
        orderBy: { createdAt: 'desc' }
      }
    },
    orderBy: { createdAt: 'desc' }
  });
  // BigInt can't cross to client components.
  return clips.map((clip) => ({
    ...clip,
    options: clipOptions.parse(clip.options),
    sizeBytes: Number(clip.sizeBytes)
  }));
}

export type ClipSummary = Awaited<ReturnType<typeof listClips>>[number];
