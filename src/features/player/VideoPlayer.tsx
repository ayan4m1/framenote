'use client';

import { mediaUrl } from '@/lib/media';
import { usePlayer } from './PlayerProvider';
import styles from './player.module.css';

// No native controls: the annotation overlay covers the whole frame, so
// playback is driven by PlayerControls instead.
export function VideoPlayer({ videoId }: { videoId: string }) {
  const { videoRef, handlers } = usePlayer();

  return (
    <video
      ref={videoRef}
      className={styles.video}
      src={mediaUrl(videoId, 'video')}
      poster={mediaUrl(videoId, 'poster')}
      preload="metadata"
      playsInline
      {...handlers}
    />
  );
}
