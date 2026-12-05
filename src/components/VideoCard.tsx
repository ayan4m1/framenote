import Link from 'next/link';
import type { VideoSummary } from '@/lib/dal/videos';
import { mediaUrl } from '@/lib/media';
import { formatMs } from '@/lib/time';
import { StatusBadge } from './StatusBadge';
import styles from './VideoCard.module.css';

export function VideoCard({ video }: { video: VideoSummary }) {
  const ready = video.status === 'READY';

  return (
    <Link href={`/videos/${video.id}`} className={styles.card}>
      <div className={styles.thumb}>
        {ready ? (
          // Served by Caddy from the media volume, not through next/image.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl(video.id, 'poster')} alt="" loading="lazy" />
        ) : (
          <StatusBadge videoId={video.id} status={video.status} />
        )}
        {ready && video.durationMs !== null && (
          <span className={styles.duration}>{formatMs(video.durationMs)}</span>
        )}
      </div>
      <span className={styles.title}>{video.title}</span>
    </Link>
  );
}
