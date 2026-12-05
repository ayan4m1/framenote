// Client-safe helpers for media served by Caddy under /media/<videoId>/.
// The worker writes these files; see src/worker/paths.ts.

export const MEDIA_FILES = {
  video: 'video.mp4',
  poster: 'poster.jpg',
  sprite: 'sprite.jpg'
} as const;

// Timeline preview sprite: COLUMNS x ROWS thumbnails sampled evenly across
// the video, each THUMB_WIDTH px wide (height follows the aspect ratio).
export const SPRITE = { columns: 10, rows: 10, thumbWidth: 160 } as const;

export function mediaUrl(videoId: string, file: keyof typeof MEDIA_FILES) {
  return `/media/${videoId}/${MEDIA_FILES[file]}`;
}
