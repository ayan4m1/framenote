import { mkdir, mkdtemp, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { prisma } from '@/lib/prisma';
import { lockUser, storageUsed, uploadLimits } from '@/lib/storage';
import { formatMs, formatMsPrecise } from '@/lib/time';
import { formatBytes } from '@/lib/uploads';
import { clipOptions } from '@/lib/validation';
import { buildClipFilter, clipLabel } from '../clipFilter';
import { probe, renderClip as render } from '../ffmpeg';
import { clipPath, clipsDir, drawingFile, mediaPath } from '../paths';

// DejaVu ships with the worker image (fonts-dejavu-core).
const FONT_PATH =
  process.env.CLIP_FONT_PATH ??
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';

const DEFAULT_FPS = 30;

async function markFailed(clipId: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`render-clip ${clipId} failed:`, message);
  await prisma.videoClip.updateMany({
    where: { id: clipId },
    data: { status: 'FAILED', error: message.slice(0, 2000) }
  });
}

// Renders a VideoClip from the processed MP4, applying what its options ask
// for, then counts the file against its creator's quota. Like processVideo,
// failures are recorded on the clip rather than retried.
export async function renderClip(clipId: string) {
  const clip = await prisma.videoClip.findUnique({
    where: { id: clipId },
    select: {
      videoId: true,
      startMs: true,
      endMs: true,
      options: true,
      createdById: true,
      video: {
        select: {
          width: true,
          height: true,
          fps: true,
          videoAnnotations: {
            select: {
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
          },
          videoDrawings: {
            select: { startMs: true, endMs: true, path: true },
            orderBy: [{ startMs: 'asc' }, { id: 'asc' }]
          },
          videoTimeRescales: {
            select: { startMs: true, endMs: true, factor: true }
          },
          videoPausePoints: { select: { atMs: true } }
        }
      }
    }
  });
  // Deleted before the job ran.
  if (!clip) {
    console.log(`render-clip ${clipId} skipped: clip was deleted`);
    return;
  }

  const { videoId, createdById, video } = clip;
  const startedAt = Date.now();
  const range = `${formatMsPrecise(clip.startMs)}–${formatMsPrecise(clip.endMs)}`;
  console.log(
    `render-clip ${clipId} started: video ${videoId}, ${range}, options ${JSON.stringify(clip.options)}`
  );
  const output = clipPath(videoId, clipId);
  const partial = `${output}.partial.mp4`;
  const workDir = await mkdtemp(path.join(tmpdir(), 'framenote-clip-'));

  try {
    const options = clipOptions.parse(clip.options);
    const input = mediaPath(videoId, 'video');
    const source = await probe(input);

    const annotations = options.burnAnnotations ? video.videoAnnotations : [];
    // Labels go to files in workDir, which is ffmpeg's cwd (see ClipAnnotation).
    const clipAnnotations = await Promise.all(
      annotations.map(async ({ note, ...annotation }, i) => {
        const labelFile = `label-${i}.txt`;
        await writeFile(path.join(workDir, labelFile), clipLabel(note));
        return { ...annotation, labelFile };
      })
    );

    const drawings = options.burnAnnotations
      ? video.videoDrawings.map(({ path: relPath, ...drawing }) => ({
          ...drawing,
          file: drawingFile(relPath)
        }))
      : [];

    const filter = buildClipFilter({
      startMs: clip.startMs,
      endMs: clip.endMs,
      annotations: clipAnnotations,
      drawings,
      rescales: options.applyRescales ? video.videoTimeRescales : [],
      pausePointsMs: options.includePausePoints
        ? video.videoPausePoints.map((p) => p.atMs)
        : [],
      hasAudio: source.hasAudio,
      frameWidth: source.width ?? video.width ?? 1280,
      frameHeight: source.height ?? video.height ?? 720,
      fps: source.fps ?? video.fps ?? DEFAULT_FPS,
      fontFile: FONT_PATH
    });

    await mkdir(clipsDir(videoId), { recursive: true });
    await render(input, partial, {
      startMs: clip.startMs,
      endMs: clip.endMs,
      filter,
      hasAudio: source.hasAudio,
      overlays: drawings.map((d) => d.file),
      cwd: workDir
    });
    await rename(partial, output);

    const { durationMs } = await probe(output);
    const { size } = await stat(output);

    const result = await prisma.$transaction(async (tx) => {
      await lockUser(tx, createdById);
      const [used, limits] = await Promise.all([
        storageUsed(tx, createdById),
        uploadLimits(tx, createdById)
      ]);
      if (size > limits.perFile) {
        return { status: 'too-large' as const, perFile: limits.perFile };
      }
      if (used + size > limits.total) {
        return { status: 'full' as const };
      }
      const { count } = await tx.videoClip.updateMany({
        where: { id: clipId },
        data: { status: 'READY', error: null, durationMs, sizeBytes: size }
      });
      return { status: count ? ('ready' as const) : ('deleted' as const) };
    });

    const elapsed = `${((Date.now() - startedAt) / 1000).toFixed(1)} s`;
    if (result.status === 'ready') {
      console.log(
        `render-clip ${clipId} ready: ${formatMs(durationMs)}, ${formatBytes(size)}, took ${elapsed}`
      );
    } else {
      await rm(output, { force: true });
    }
    if (result.status === 'deleted') {
      console.log(
        `render-clip ${clipId} discarded: clip was deleted during render (took ${elapsed})`
      );
    }
    if (result.status === 'too-large') {
      await markFailed(
        clipId,
        `This clip is larger than your per-file limit of ${formatBytes(result.perFile)}. Export a shorter range.`
      );
    }
    if (result.status === 'full') {
      await markFailed(
        clipId,
        'Not enough storage space for this clip. Delete some videos or clips and try again.'
      );
    }
  } catch (error) {
    // Nothing has been counted against the quota yet, so drop any output.
    await rm(partial, { force: true });
    await rm(output, { force: true });
    await markFailed(clipId, error);
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
