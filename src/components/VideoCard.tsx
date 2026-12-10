import Link from 'next/link';
import type { VideoSummary } from '@/lib/dal/videos';
import { mediaUrl } from '@/lib/media';
import { formatMs } from '@/lib/time';
import { StatusBadge } from './StatusBadge';
import { TagChips } from './TagChips';
import styles from './VideoCard.module.css';

// With onToggleSelect, a checkbox sits over the thumbnail. It's a sibling of
// the link rather than inside it, since interactive elements can't nest.
// `byline` is a muted line under the title (e.g. who uploaded it).
export function VideoCard({
  video,
  byline,
  selected,
  onToggleSelect
}: {
  video: VideoSummary;
  byline?: string;
  selected?: boolean;
  onToggleSelect?: () => void;
}) {
  const ready = video.status === 'READY';

  return (
    <div className={styles.wrapper} data-selected={selected || undefined}>
      <Link href={`/videos/${video.id}`} className={styles.card}>
        <div className={styles.thumb}>
          {ready ? (
            // Served by Caddy from the media volume, not through next/image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl(video.id, 'poster')} alt="" loading="lazy" />
          ) : (
            <StatusBadge
              videoId={video.id}
              status={video.status}
              progress={{
                phase: video.phase,
                progressPct: video.progressPct,
                phaseStartedAt: video.phaseStartedAt?.toISOString() ?? null
              }}
            />
          )}
          {ready && video.durationMs !== null && (
            <span className={styles.duration}>
              {formatMs(video.durationMs)}
            </span>
          )}
        </div>
        <span className={styles.title}>{video.title}</span>
        {byline && <span className={styles.byline}>{byline}</span>}
      </Link>
      <TagChips tags={video.tags.map((t) => t.tag)} />
      {onToggleSelect && (
        <input
          type="checkbox"
          className={styles.select}
          checked={selected ?? false}
          onChange={onToggleSelect}
          aria-label={`Select ${video.title}`}
        />
      )}
    </div>
  );
}
