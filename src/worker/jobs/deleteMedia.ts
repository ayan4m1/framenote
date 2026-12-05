import { rm } from 'node:fs/promises';
import { mediaDir, uploadInfoPath, uploadPath } from '../paths';

export async function deleteMedia(videoId: string) {
  await rm(mediaDir(videoId), { recursive: true, force: true });
  await rm(uploadPath(videoId), { force: true });
  await rm(uploadInfoPath(videoId), { force: true });
}
