import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

const POLL_MS = 2000;

// Server-sent events with the video's processing status. Polls the database,
// since the worker updates status outside of this process; closes once the
// video is READY or FAILED.
export async function GET(
  request: Request,
  ctx: RouteContext<'/api/videos/[videoId]/events'>
) {
  const user = await getCurrentUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  const { videoId } = await ctx.params;

  const readStatus = () =>
    prisma.video.findFirst({
      where: { id: videoId, uploaderId: user.id },
      select: { status: true, error: true }
    });

  if (!(await readStatus())) return new Response('Not found', { status: 404 });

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
        if (!video || video.status === 'READY' || video.status === 'FAILED') {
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
