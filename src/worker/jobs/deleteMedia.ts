import { rm } from 'node:fs/promises';
import { clipPath, mediaDir, uploadInfoPath, uploadPath } from '../paths';

export async function deleteMedia(videoId: string, clipId?: string) {
  if (clipId) {
    await rm(clipPath(videoId, clipId), { force: true });
    return;
  }
  // Includes the video's clips/ directory.
  await rm(mediaDir(videoId), { recursive: true, force: true });
  await rm(uploadPath(videoId), { force: true });
  await rm(uploadInfoPath(videoId), { force: true });
}
