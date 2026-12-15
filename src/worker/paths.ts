import path from 'node:path';
import { MEDIA_FILES } from '@/lib/media';

// Containers set MEDIA_DIR; `next dev` on the host uses the ./.media bind
// mount from docker-compose.dev.yml.
const MEDIA_DIR =
  process.env.MEDIA_DIR ??
  (process.env.NODE_ENV === 'production' ? '/srv/media' : '.media');
const UPLOAD_DIR = process.env.UPLOAD_DIR ?? '/srv/uploads';

// tusd's filestore keeps each upload at UPLOAD_DIR/<id> plus <id>.info, and
// the upload ID is the video ID (see the pre-create hook).
export function uploadPath(videoId: string) {
  return path.join(UPLOAD_DIR, videoId);
}

export function uploadInfoPath(videoId: string) {
  return `${uploadPath(videoId)}.info`;
}

// Served by Caddy at /media/<videoId>/<file>.
export function mediaDir(videoId: string) {
  return path.join(MEDIA_DIR, videoId);
}

export function clipsDir(videoId: string) {
  return path.join(mediaDir(videoId), 'clips');
}

// Served by Caddy at /media/<videoId>/clips/<clipId>.mp4 (see clipUrl).
export function clipPath(videoId: string, clipId: string) {
  return path.join(clipsDir(videoId), `${clipId}.mp4`);
}

export function mediaPath(videoId: string, file: keyof typeof MEDIA_FILES) {
  return path.join(mediaDir(videoId), MEDIA_FILES[file]);
}

// Drawn annotations' PNGs (see VideoDrawing.path).
export function drawingsDir(videoId: string) {
  return path.join(mediaDir(videoId), 'drawings');
}

// `relPath` is VideoDrawing.path, relative to MEDIA_DIR.
export function drawingFile(relPath: string) {
  return path.join(MEDIA_DIR, relPath);
}
