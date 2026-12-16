import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { editableBy } from '@/lib/videos';

const POLL_MS = 2000;
const MAX_WATCHED_CLIPS = 100;

// Server-sent events with the video's processing status and progress, and
// the status of any clips rendering from it. Polls the database, since the
// worker updates status outside of this process; closes once the video is
// READY or FAILED and no clip is still PROCESSING.
//
// `?clips=<id>,<id>` names clips the client saw rendering, so their final
// status is sent even if they settled before the stream connected.
export async function GET(
  request: Request,
  ctx: RouteContext<'/api/videos/[videoId]/events'>
) {
  const user = await getCurrentUser();
  if (!user) {
    return new Response('Unauthorized', { status: 401 });
  }
  const { videoId } = await ctx.params;

  // Clips seen rendering stay in the payload so their final status is sent.
  const requested = new URL(request.url).searchParams.get('clips');
  const watched = new Set<string>(
    requested ? requested.split(',').slice(0, MAX_WATCHED_CLIPS) : []
  );
  const readStatus = async () => {
    const video = await prisma.video.findFirst({
      where: { id: videoId, ...editableBy(user.id) },
      select: {
        status: true,
        error: true,
        phase: true,
        progressPct: true,
        phaseStartedAt: true,
        videoClips: {
          where: {
            OR: [{ status: 'PROCESSING' }, { id: { in: [...watched] } }]
          },
          select: { id: true, status: true, error: true },
          orderBy: { createdAt: 'asc' }
        }
      }
    });
    if (!video) {
      return null;
    }
    const { videoClips: clips, ...rest } = video;
    for (const clip of clips) {
      watched.add(clip.id);
    }
    return { ...rest, clips };
  };

  if (!(await readStatus())) {
    return new Response('Not found', { status: 404 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let last = '';
      while (!request.signal.aborted) {
        const video = await readStatus();
        const payload = JSON.stringify(video ?? { status: 'DELETED' });
        if (payload !== last) {
          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
          last = payload;
        }
        const settled = video?.status === 'READY' || video?.status === 'FAILED';
        const rendering = video?.clips.some((c) => c.status === 'PROCESSING');
        if (!video || (settled && !rendering)) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
      controller.close();
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive'
    }
  });
}
