import {
  createBoss,
  ensureQueues,
  QUEUES,
  type DeleteMediaJob,
  type ProcessVideoJob,
  type RenderClipJob,
  type SendPasswordResetJob
} from '@/lib/jobs';
import { prisma } from '@/lib/prisma';
import { pruneRateLimits } from '@/lib/rate-limit';
import { deleteMedia } from './jobs/deleteMedia';
import { processVideo } from './jobs/processVideo';
import { renderClip } from './jobs/renderClip';
import { sendPasswordReset } from './jobs/sendPasswordReset';

// Transcodes and clip renders share one pool of ffmpeg slots. Each queue can
// hold that many jobs at once, but only WORKER_THREADS of them run ffmpeg.
const WORKER_THREADS = Math.max(1, Number(process.env.WORKER_THREADS) || 2);
const ffmpegSlots = createLimiter(WORKER_THREADS);

function createLimiter(limit: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async function <T>(task: () => Promise<T>): Promise<T> {
    if (active >= limit) {
      await new Promise<void>((resolve) => waiting.push(resolve));
    } else {
      active++;
    }
    try {
      return await task();
    } finally {
      // Hand the slot straight to the next waiter, or free it.
      const next = waiting.shift();
      if (next) {
        next();
      } else {
        active--;
      }
    }
  };
}

const boss = createBoss({ maintenance: true });
boss.on('error', (error) => console.error('pg-boss error', error));

await boss.start();
await ensureQueues(boss);

await boss.work<ProcessVideoJob>(
  QUEUES.processVideo,
  { localConcurrency: WORKER_THREADS },
  async (jobs) => {
    for (const job of jobs) {
      await ffmpegSlots(() => processVideo(job.data.videoId));
    }
  }
);

await boss.work<RenderClipJob>(
  QUEUES.renderClip,
  { localConcurrency: WORKER_THREADS },
  async (jobs) => {
    for (const job of jobs) {
      await ffmpegSlots(() => renderClip(job.data.clipId));
    }
  }
);

await boss.work<DeleteMediaJob>(QUEUES.deleteMedia, async (jobs) => {
  for (const job of jobs) {
    await deleteMedia(job.data.videoId, job.data.clipId);
  }
});

await boss.work<SendPasswordResetJob>(
  QUEUES.sendPasswordReset,
  async (jobs) => {
    for (const job of jobs) {
      // pg-boss records failures silently, so log both outcomes here.
      try {
        const info = await sendPasswordReset(job.data);
        console.log(
          `sent password reset email to ${job.data.to} (${info.response})`
        );
      } catch (error) {
        console.error(`password reset email to ${job.data.to} failed`, error);
        throw error;
      }
    }
  }
);

// Expired rate-limit windows are reset on their next hit anyway; this just
// keeps keys that are never seen again from piling up.
await boss.schedule(QUEUES.pruneRateLimits, '17 * * * *');
await boss.work(QUEUES.pruneRateLimits, async () => {
  const count = await pruneRateLimits();
  if (count) {
    console.log(`pruned ${count} expired rate limits`);
  }
});

console.log(`worker ready (${WORKER_THREADS} ffmpeg threads)`);

async function shutdown(signal: string) {
  console.log(`${signal} received, stopping worker`);
  await boss.stop();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
