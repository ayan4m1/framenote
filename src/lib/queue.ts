import 'server-only';
import type { PgBoss } from 'pg-boss';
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

// One started pg-boss instance per server process (survives dev hot reloads).
const globalForBoss = globalThis as unknown as { boss?: Promise<PgBoss> };

function getBoss() {
  globalForBoss.boss ??= (async () => {
    const boss = createBoss({ maintenance: false });
    boss.on('error', (error) => console.error('pg-boss error', error));
    await boss.start();
    await ensureQueues(boss);
    return boss;
  })();
  return globalForBoss.boss;
}

export async function enqueueProcessVideo(data: ProcessVideoJob) {
  await (await getBoss()).send(QUEUES.processVideo, data);
}

export async function enqueueRenderClip(data: RenderClipJob) {
  await (await getBoss()).send(QUEUES.renderClip, data);
}

export async function enqueueDeleteMedia(data: DeleteMediaJob) {
  await (await getBoss()).send(QUEUES.deleteMedia, data);
}

export async function enqueuePasswordReset(data: SendPasswordResetJob) {
  await (await getBoss()).send(QUEUES.sendPasswordReset, data);
}

export async function enqueueGroupAdded(data: SendGroupAddedJob) {
  await (await getBoss()).send(QUEUES.sendGroupAdded, data);
}
