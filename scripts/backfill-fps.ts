// Fill in Video.fps for videos processed before the frame rate was stored.
// Reads the processed MP4s from the media volume, so run it in the worker:
//
//   docker compose exec worker node dist/backfill-fps.mjs [--dry-run]
//
// Only READY videos with no fps are touched; running it again is a no-op.
// Videos whose file is missing or unreadable are reported and skipped, and
// keep using the player's default frame rate.
import { parseArgs } from 'node:util';
import { prisma } from '@/lib/prisma';
import { probe } from '@/worker/ffmpeg';
import { mediaPath } from '@/worker/paths';

async function main() {
  const { values } = parseArgs({
    options: { 'dry-run': { type: 'boolean', default: false } }
  });
  const dryRun = values['dry-run'];

  const videos = await prisma.video.findMany({
    where: { status: 'READY', fps: null },
    select: { id: true, title: true },
    orderBy: { createdAt: 'asc' }
  });
  if (videos.length === 0) {
    console.log('No videos need a frame rate.');
    return 0;
  }

  let updated = 0;
  let failed = 0;
  for (const video of videos) {
    const label = `${video.id} "${video.title}"`;
    try {
      const { fps } = await probe(mediaPath(video.id, 'video'));
      if (fps === null) {
        console.warn(`skip ${label}: no frame rate in the file`);
        failed++;
        continue;
      }
      if (!dryRun) {
        await prisma.video.update({ where: { id: video.id }, data: { fps } });
      }
      console.log(`${dryRun ? 'would set' : 'set'} ${label}: ${fps.toFixed(3)} fps`);
      updated++;
    } catch (error) {
      console.warn(
        `skip ${label}: ${error instanceof Error ? error.message : error}`
      );
      failed++;
    }
  }

  console.log(
    `${dryRun ? 'Would update' : 'Updated'} ${updated} of ${videos.length}; ${failed} skipped.`
  );
  return failed ? 1 : 0;
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    return 1;
  })
  .then(async (code) => {
    await prisma.$disconnect();
    process.exit(code);
  });
