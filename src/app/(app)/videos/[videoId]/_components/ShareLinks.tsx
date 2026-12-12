'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBan,
  faCheck,
  faCopy,
  faLink
} from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/action-result';
import type { ShareLinkSummary } from '@/lib/dal/videos';
import type { ShareLinkExpiry } from '@/lib/validation';
import styles from '../video.module.css';

const EXPIRY_OPTIONS: { value: ShareLinkExpiry; label: string }[] = [
  { value: '7d', label: 'Expires in 7 days' },
  { value: '1d', label: 'Expires in 1 day' },
  { value: '30d', label: 'Expires in 30 days' },
  { value: 'never', label: 'Never expires' }
];

// Dates render on server and client, so format in UTC to avoid hydration
// mismatches across time zones.
const formatDate = (date: Date) => date.toISOString().slice(0, 10);

export function ShareLinks({
  links,
  create,
  revoke,
  heading = 'Share links',
  hint = 'Anyone with a link can watch the video and read its annotations, and leave comments if you allow it.',
  compact = false
}: {
  links: ShareLinkSummary[];
  create: (
    expiry: ShareLinkExpiry,
    allowComments: boolean
  ) => Promise<ActionResult>;
  revoke: (id: number) => Promise<ActionResult>;
  heading?: string;
  hint?: string;
  // Nested in another section (a clip row): no rule or top margin, and no
  // comments, since clip links show only the rendered clip.
  compact?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [expiry, setExpiry] = useState<ShareLinkExpiry>('7d');
  const [allowComments, setAllowComments] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  const run = (write: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const result = await write();
      setError(result.ok ? null : result.error);
    });

  return (
    <section className={styles.share} data-compact={compact || undefined}>
      <h2>{heading}</h2>
      <p className={styles.hint}>{hint}</p>

      <div className={styles.shareCreate}>
        <select
          value={expiry}
          onChange={(event) => setExpiry(event.target.value as ShareLinkExpiry)}
        >
          {EXPIRY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {!compact && (
          <label className={styles.shareOption}>
            <input
              type="checkbox"
              checked={allowComments}
              onChange={(event) => setAllowComments(event.target.checked)}
            />
            Allow comments
          </label>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => create(expiry, allowComments))}
        >
          <FontAwesomeIcon icon={faLink} /> Create link
        </button>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}

      {links.length > 0 && (
        <ul className={styles.shareList}>
          {links.map((link) => {
            const path = `/share/${link.token}`;
            return (
              <li key={link.id}>
                <code title={path}>{path.slice(0, 20)}…</code>
                <span className={styles.hint}>
                  {link.expiresAt
                    ? `Expires ${formatDate(link.expiresAt)}`
                    : 'No expiry'}
                  {link.allowComments && ' · Comments on'}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      new URL(path, window.location.origin).toString()
                    );
                    setCopied(link.id);
                  }}
                >
                  <FontAwesomeIcon
                    icon={copied === link.id ? faCheck : faCopy}
                  />{' '}
                  {copied === link.id ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  className="danger"
                  disabled={pending}
                  onClick={() => run(() => revoke(link.id))}
                >
                  <FontAwesomeIcon icon={faBan} /> Revoke
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
