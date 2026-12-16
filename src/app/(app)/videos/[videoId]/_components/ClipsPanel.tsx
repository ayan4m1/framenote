'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faDownload,
  faShareNodes,
  faSpinner,
  faTrash,
  faTriangleExclamation
} from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition } from 'react';
import { useClipStatus } from '@/features/clips/useClipStatus';
import type { ActionResult } from '@/lib/action-result';
import type { ClipSummary } from '@/lib/dal/clips';
import { clipUrl, downloadUrl } from '@/lib/media';
import { formatMs } from '@/lib/time';
import { formatBytes } from '@/lib/uploads';
import type { ShareLinkExpiry } from '@/lib/validation';
import { ShareLinks } from './ShareLinks';
import styles from '../video.module.css';

const OPTION_LABELS = {
  burnAnnotations: 'Annotations',
  applyRescales: 'Time scaling',
  includePausePoints: 'Pause holds'
} as const;

export function ClipsPanel({
  videoId,
  title,
  clips,
  remove,
  createShare,
  revokeShare
}: {
  videoId: string;
  title: string;
  clips: ClipSummary[];
  remove: (clipId: string) => Promise<ActionResult>;
  createShare: (
    clipId: string,
    expiry: ShareLinkExpiry
  ) => Promise<ActionResult>;
  revokeShare: (id: number) => Promise<ActionResult>;
}) {
  useClipStatus(
    videoId,
    clips.filter((c) => c.status === 'PROCESSING').map((c) => c.id)
  );

  return (
    <section className={styles.clips}>
      <h2>Clips</h2>
      {clips.length === 0 ? (
        <p className={styles.hint}>
          Use Export clip under the player to render the whole video (or
          selected A-B loop) as a downloadable MP4.
        </p>
      ) : (
        <ul className={styles.clipList}>
          {clips.map((clip) => (
            <ClipRow
              key={clip.id}
              videoId={videoId}
              title={title}
              clip={clip}
              remove={() => remove(clip.id)}
              createShare={(expiry) => createShare(clip.id, expiry)}
              revokeShare={revokeShare}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function ClipRow({
  videoId,
  title,
  clip,
  remove,
  createShare,
  revokeShare
}: {
  videoId: string;
  title: string;
  clip: ClipSummary;
  remove: () => Promise<ActionResult>;
  createShare: (expiry: ShareLinkExpiry) => Promise<ActionResult>;
  revokeShare: (id: number) => Promise<ActionResult>;
}) {
  const [sharing, setSharing] = useState(clip.shareLinks.length > 0);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const range = `${formatMs(clip.startMs)}–${formatMs(clip.endMs)}`;
  const tags = (Object.keys(OPTION_LABELS) as (keyof typeof OPTION_LABELS)[])
    .filter((key) => clip.options[key])
    .map((key) => OPTION_LABELS[key]);

  return (
    <li className={styles.clip}>
      <div className={styles.clipRow}>
        <span className={styles.clipRange}>{range}</span>
        {tags.length > 0 && (
          <span className={styles.clipTags}>
            {tags.map((tag) => (
              <span key={tag} className={styles.clipTag}>
                {tag}
              </span>
            ))}
          </span>
        )}
        <span
          className={styles.clipStatus}
          data-status={clip.status}
          title={clip.error ?? undefined}
        >
          {clip.status === 'PROCESSING' && (
            <>
              <FontAwesomeIcon icon={faSpinner} spin /> Rendering…
            </>
          )}
          {clip.status === 'READY' &&
            `${formatMs(clip.durationMs ?? 0)} · ${formatBytes(clip.sizeBytes)}`}
          {clip.status === 'FAILED' && (
            <>
              <FontAwesomeIcon icon={faTriangleExclamation} />{' '}
              {clip.error ?? 'Rendering failed'}
            </>
          )}
        </span>

        <span className={styles.clipActions}>
          {clip.status === 'READY' && (
            <>
              <a
                className="button"
                href={downloadUrl(clipUrl(videoId, clip.id))}
                download={`${title} (${range.replace(/:/g, '.')}).mp4`}
              >
                <FontAwesomeIcon icon={faDownload} /> Download
              </a>
              <button
                type="button"
                aria-expanded={sharing}
                onClick={() => setSharing((s) => !s)}
              >
                <FontAwesomeIcon icon={faShareNodes} /> Share
              </button>
            </>
          )}
          <button
            type="button"
            className="danger"
            disabled={pending}
            onClick={() => {
              if (!confirm('Delete this clip and its share links?')) {
                return;
              }
              startTransition(async () => {
                const result = await remove();
                if (!result.ok) {
                  setError(result.error);
                }
              });
            }}
          >
            <FontAwesomeIcon icon={faTrash} /> Delete
          </button>
        </span>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {clip.status === 'READY' && sharing && (
        <ShareLinks
          compact
          heading="Clip share links"
          hint="Anyone with a link can watch and download this clip."
          links={clip.shareLinks}
          create={createShare}
          revoke={revokeShare}
        />
      )}
    </li>
  );
}
