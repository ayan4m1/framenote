import {
  createBoss,
  ensureQueues,
  QUEUES,
  type DeleteMediaJob,
  type ProcessVideoJob
} from '@/lib/jobs';
import { prisma } from '@/lib/prisma';
import { pruneRateLimits } from '@/lib/rate-limit';
import { deleteMedia } from './jobs/deleteMedia';
import { processVideo } from './jobs/processVideo';

const boss = createBoss({ maintenance: true });
boss.on('error', (error) => console.error('pg-boss error', error));

await boss.start();
await ensureQueues(boss);

await boss.work<ProcessVideoJob>(QUEUES.processVideo, async (jobs) => {
  for (const job of jobs) await processVideo(job.data.videoId);
});

await boss.work<DeleteMediaJob>(QUEUES.deleteMedia, async (jobs) => {
  for (const job of jobs) await deleteMedia(job.data.videoId);
});

// Expired rate-limit windows are reset on their next hit anyway; this just
// keeps keys that are never seen again from piling up.
await boss.schedule(QUEUES.pruneRateLimits, '17 * * * *');
await boss.work(QUEUES.pruneRateLimits, async () => {
  const count = await pruneRateLimits();
  if (count) console.log(`pruned ${count} expired rate limits`);
});

console.log('worker ready');

async function shutdown(signal: string) {
  console.log(`${signal} received, stopping worker`);
  await boss.stop();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
