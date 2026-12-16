import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import type { ProcessingPhase } from '@/generated/prisma/enums';
import { SPRITE } from '@/lib/media';
import { prisma } from '@/lib/prisma';
import { formatMs } from '@/lib/time';
import { formatBytes } from '@/lib/uploads';
import { poster, probe, sprite, transcode } from '../ffmpeg';
import { mediaDir, mediaPath, uploadInfoPath, uploadPath } from '../paths';

const PROGRESS_INTERVAL_MS = 1500;

const clearedProgress = {
  phase: null,
  progressPct: null,
  phaseStartedAt: null
};

// Records the current phase and its progress on the video for the events
// route to stream. Writes are throttled, except on a phase change or with
// `force`, and never throw: progress is best-effort and mustn't fail the job.
function createProgressReporter(videoId: string) {
  let phase: ProcessingPhase | null = null;
  let lastWrite = 0;
  let writing: Promise<unknown> = Promise.resolve();

  return function report(
    next: ProcessingPhase,
    pct: number | null,
    force = false
  ) {
    const changed = next !== phase;
    const now = Date.now();
    if (!changed && !force && now - lastWrite < PROGRESS_INTERVAL_MS) {
      return;
    }
    phase = next;
    lastWrite = now;
    const progressPct = pct === null ? null : Math.min(Math.max(pct, 0), 99.9);
    // Chained so a slow write can't land after a newer one.
    writing = writing.then(() =>
      prisma.video
        .updateMany({
          where: { id: videoId, status: 'PROCESSING' },
          data: {
            phase: next,
            progressPct,
            ...(changed && { phaseStartedAt: new Date(now) })
          }
        })
        .catch((error) =>
          console.error(`process-video ${videoId} progress write failed`, error)
        )
    );
  };
}

async function sha256(file: string, onProgress: (pct: number) => void) {
  const { size } = await stat(file);
  const hash = createHash('sha256');
  const stream = createReadStream(file);
  let read = 0;
  stream.on('data', (chunk) => {
    read += chunk.length;
    if (size > 0) {
      onProgress((read / size) * 100);
    }
  });
  await pipeline(stream, hash);
  return hash.digest('hex');
}

async function markFailed(videoId: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`process-video ${videoId} failed:`, message);
  await prisma.video.updateMany({
    where: { id: videoId },
    data: {
      status: 'FAILED',
      error: message.slice(0, 2000),
      ...clearedProgress
    }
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
  const report = createProgressReporter(videoId);
  const startedAt = Date.now();

  try {
    const { size: uploadSize } = await stat(input);
    console.log(
      `process-video ${videoId} started: upload ${formatBytes(uploadSize)}`
    );
    const source = await probe(input);
    if (!source.hasVideo) {
      throw new Error('The file has no video stream.');
    }

    report('HASHING', 0);
    const hash = await sha256(input, (pct) => report('HASHING', pct));
    const duplicate = await prisma.video.findUnique({
      where: { hash },
      select: { id: true, title: true }
    });
    if (duplicate && duplicate.id !== videoId) {
      throw new Error(`Already uploaded as "${duplicate.title}".`);
    }

    await mkdir(outDir, { recursive: true });
    // Without a duration there's nothing to measure progress against.
    report('TRANSCODING', source.durationMs ? 0 : null);
    await transcode(input, partial, (outTimeMs) => {
      if (source.durationMs) {
        report('TRANSCODING', (outTimeMs / source.durationMs) * 100);
      }
    });
    await rename(partial, video);

    // Probe the output: ffmpeg applies rotation metadata, so these are the
    // dimensions the browser will actually display.
    const output = await probe(video);
    report('THUMBNAILS', 0);
    await poster(
      video,
      mediaPath(videoId, 'poster'),
      Math.min(1, output.durationMs / 2000)
    );
    report('THUMBNAILS', 50, true);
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
        fps: output.fps,
        ...clearedProgress
      }
    });

    const elapsed = `${((Date.now() - startedAt) / 1000).toFixed(1)} s`;
    if (count === 0) {
      // Deleted while processing; the delete-media job may have run already.
      await rm(outDir, { recursive: true, force: true });
      console.log(
        `process-video ${videoId} discarded: video was deleted during processing (took ${elapsed})`
      );
    } else {
      const { size } = await stat(video);
      console.log(
        `process-video ${videoId} ready: ${formatMs(output.durationMs)}, ${output.width}x${output.height} @ ${output.fps ? Number(output.fps.toFixed(2)) : '?'} fps, ${formatBytes(size)}, took ${elapsed}`
      );
    }
    await rm(input, { force: true });
    await rm(uploadInfoPath(videoId), { force: true });
  } catch (error) {
    await rm(partial, { force: true });
    await markFailed(videoId, error);
  }
}
