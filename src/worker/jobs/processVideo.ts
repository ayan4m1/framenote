import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { SPRITE } from '@/lib/media';
import { prisma } from '@/lib/prisma';
import { poster, probe, sprite, transcode } from '../ffmpeg';
import { mediaDir, mediaPath, uploadInfoPath, uploadPath } from '../paths';

async function sha256(file: string) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(file), hash);
  return hash.digest('hex');
}

async function markFailed(videoId: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`process-video ${videoId} failed:`, message);
  await prisma.video.updateMany({
    where: { id: videoId },
    data: { status: 'FAILED', error: message.slice(0, 2000) }
  });
}

// Upload -> MP4 + poster + timeline sprite, then mark the video READY.
// Failures are recorded on the video instead of thrown, so the queue doesn't
// retry; the upload is kept until the video is deleted.
export async function processVideo(videoId: string) {
  const input = uploadPath(videoId);
  const outDir = mediaDir(videoId);
  const video = mediaPath(videoId, 'video');
  const partial = `${video}.partial.mp4`;

  try {
    const source = await probe(input);
    if (!source.hasVideo) throw new Error('The file has no video stream.');

    const hash = await sha256(input);
    const duplicate = await prisma.video.findUnique({
      where: { hash },
      select: { id: true, title: true }
    });
    if (duplicate && duplicate.id !== videoId) {
      throw new Error(`Already uploaded as "${duplicate.title}".`);
    }

    await mkdir(outDir, { recursive: true });
    await transcode(input, partial);
    await rename(partial, video);

    // Probe the output: ffmpeg applies rotation metadata, so these are the
    // dimensions the browser will actually display.
    const output = await probe(video);
    await poster(video, mediaPath(videoId, 'poster'), Math.min(1, output.durationMs / 2000));
    await sprite(video, mediaPath(videoId, 'sprite'), {
      durationMs: output.durationMs,
      ...SPRITE
    });

    const { count } = await prisma.video.updateMany({
      where: { id: videoId },
      data: {
        status: 'READY',
        error: null,
        hash,
        durationMs: output.durationMs,
        width: output.width,
        height: output.height,
        fps: output.fps
      }
    });

    if (count === 0) {
      // Deleted while processing; the delete-media job may have run already.
      await rm(outDir, { recursive: true, force: true });
    }
    await rm(input, { force: true });
    await rm(uploadInfoPath(videoId), { force: true });
  } catch (error) {
    await rm(partial, { force: true });
    await markFailed(videoId, error);
  }
}
