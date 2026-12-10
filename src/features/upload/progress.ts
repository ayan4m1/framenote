import type { ProcessingPhase } from '@/generated/prisma/enums';

export const PHASE_LABELS: Record<ProcessingPhase, string> = {
  HASHING: 'Checking file',
  TRANSCODING: 'Transcoding',
  THUMBNAILS: 'Generating thumbnails'
};

// Remaining time at the phase's average rate so far; null until there's
// enough progress for that to mean anything.
export function etaMs(
  pct: number | null,
  phaseStartedAt: Date | string | null,
  now = Date.now()
) {
  if (pct === null || phaseStartedAt === null || pct < 2) {
    return null;
  }
  const elapsed = now - new Date(phaseStartedAt).getTime();
  if (elapsed < 5000) {
    return null;
  }
  return (elapsed * (100 - pct)) / pct;
}

export function formatEta(ms: number) {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) {
    return 'less than a minute left';
  }
  if (minutes < 60) {
    return `about ${minutes} min left`;
  }
  const hours = Math.floor(minutes / 60);
  return `about ${hours} h ${minutes % 60} min left`;
}
