import Bottleneck from 'bottleneck';
import {
  createBoss,
  ensureQueues,
  QUEUES,
  type DeleteMediaJob,
  type ProcessVideoJob,
  type RenderClipJob,
  type SendGroupAddedJob,
  type SendPasswordResetJob
} from '@/lib/jobs';
import { prisma } from '@/lib/prisma';
import { pruneRateLimits } from '@/lib/rate-limit';
import { deleteMedia } from './jobs/deleteMedia';
import { processVideo } from './jobs/processVideo';
import { renderClip } from './jobs/renderClip';
import { sendGroupAdded } from './jobs/sendGroupAdded';
import { sendPasswordReset } from './jobs/sendPasswordReset';

// Transcodes and clip renders share one pool of ffmpeg slots. Each queue can
// hold that many jobs at once, but only WORKER_THREADS of them run ffmpeg.
const WORKER_THREADS = Math.max(1, Number(process.env.WORKER_THREADS) || 2);
const ffmpegSlots = new Bottleneck({ maxConcurrent: WORKER_THREADS });

const boss = createBoss({ maintenance: true });
boss.on('error', (error) => console.error('pg-boss error', error));

await boss.start();
await ensureQueues(boss);

await boss.work<ProcessVideoJob>(
  QUEUES.processVideo,
  { localConcurrency: WORKER_THREADS },
  async (jobs) => {
    for (const job of jobs) {
      await ffmpegSlots.schedule(() => processVideo(job.data.videoId));
    }
  }
);

await boss.work<RenderClipJob>(
  QUEUES.renderClip,
  { localConcurrency: WORKER_THREADS },
  async (jobs) => {
    for (const job of jobs) {
      await ffmpegSlots.schedule(() => renderClip(job.data.clipId));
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

await boss.work<SendGroupAddedJob>(QUEUES.sendGroupAdded, async (jobs) => {
  for (const job of jobs) {
    // pg-boss records failures silently, so log both outcomes here.
    try {
      const info = await sendGroupAdded(job.data);
      console.log(
        `sent group added email to ${job.data.to} (${info.response})`
      );
    } catch (error) {
      console.error(`group added email to ${job.data.to} failed`, error);
      throw error;
    }
  }
});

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
