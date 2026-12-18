// Shared by the Next.js app (producer) and the worker (consumer). Must not
// import server-only or next/* modules, since the worker is bundled separately.
import { PgBoss } from 'pg-boss';
import { PASSWORD_RESET_TTL_MS } from '@/lib/password-reset';

export const QUEUES = {
  processVideo: 'process-video',
  renderClip: 'render-clip',
  deleteMedia: 'delete-media',
  pruneRateLimits: 'prune-rate-limits',
  sendPasswordReset: 'send-password-reset',
  sendGroupAdded: 'send-group-added'
} as const;

export type ProcessVideoJob = { videoId: string };
export type RenderClipJob = { clipId: string };
// With clipId, only that clip's file; otherwise all of the video's media.
export type DeleteMediaJob = { videoId: string; clipId?: string };
// `url` carries the reset token, so the queue keeps these jobs briefly.
export type SendPasswordResetJob = { to: string; url: string };
// Tells `to` that `addedBy` (a name or email) added them to `groupName`.
export type SendGroupAddedJob = {
  to: string;
  groupName: string;
  addedBy: string;
  url: string;
};

export function createBoss(options: { maintenance: boolean }) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set');
  }
  // Only the worker runs pg-boss maintenance; the web app just sends jobs.
  return new PgBoss({
    connectionString,
    supervise: options.maintenance,
    schedule: options.maintenance
  });
}

export async function ensureQueues(boss: PgBoss) {
  // create_queue is ON CONFLICT DO NOTHING, so this is safe on every boot.
  // Failures are recorded on the video (status FAILED) rather than retried;
  // long transcodes need well over the default 15 minute expiry.
  await boss.createQueue(QUEUES.processVideo, {
    retryLimit: 0,
    expireInSeconds: 6 * 60 * 60
  });
  // Same as processVideo: failures land on the clip, renders can be long.
  await boss.createQueue(QUEUES.renderClip, {
    retryLimit: 0,
    expireInSeconds: 6 * 60 * 60
  });
  await boss.createQueue(QUEUES.deleteMedia, { retryLimit: 3 });
  await boss.createQueue(QUEUES.pruneRateLimits);
  // Unsent jobs are dropped once the link would have expired anyway, and
  // sent ones are deleted soon after.
  await boss.createQueue(QUEUES.sendPasswordReset, {
    retryLimit: 3,
    retentionSeconds: PASSWORD_RESET_TTL_MS / 1000,
    deleteAfterSeconds: 60
  });
  await boss.createQueue(QUEUES.sendGroupAdded, { retryLimit: 3 });
}
