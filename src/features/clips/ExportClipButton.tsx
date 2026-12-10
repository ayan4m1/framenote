'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faScissors } from '@fortawesome/free-solid-svg-icons';
import { useCallback, useState, useTransition } from 'react';
import { annotationEndMs } from '@/features/annotations/types';
import { useAnnotations } from '@/features/annotations/AnnotationsProvider';
import { usePausePoints } from '@/features/pause-points/PausePointsProvider';
import { usePlayer } from '@/features/player/PlayerProvider';
import { useTimeRescales } from '@/features/time-rescales/TimeRescalesProvider';
import type { ActionResult } from '@/lib/action-result';
import { formatMsPrecise } from '@/lib/time';
import type { ClipInput, ClipOptions } from '@/lib/validation';
import { PAUSE_HOLD_MS } from './constants';
import styles from './clips.module.css';

// Exports the A–B loop, or the whole video when no full loop is set. Lives in
// the player toolbar, inside the workspace providers.
export function ExportClipButton({
  create
}: {
  create: (input: ClipInput) => Promise<ActionResult>;
}) {
  const { loop, durationMs } = usePlayer();
  const { annotations } = useAnnotations();
  const { pausePoints } = usePausePoints();
  const { timeRescales } = useTimeRescales();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<ClipOptions>({
    burnAnnotations: true,
    applyRescales: true,
    includePausePoints: true
  });
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const looped = loop.aMs !== null && loop.bMs !== null;
  const startMs = looped ? loop.aMs! : 0;
  const endMs = looped ? loop.bMs! : Math.round(durationMs);

  // Same overlap rules the worker uses (see buildClipFilter).
  const available: Record<keyof ClipOptions, boolean> = {
    burnAnnotations: annotations.some(
      (a) => a.startMs <= endMs && annotationEndMs(a) >= startMs
    ),
    applyRescales: timeRescales.some(
      (r) => r.startMs < endMs && r.endMs > startMs
    ),
    includePausePoints: pausePoints.some(
      (p) => p.atMs >= startMs && p.atMs <= endMs
    )
  };

  const option = (key: keyof ClipOptions, label: string) => (
    <label className={styles.option}>
      <input
        type="checkbox"
        checked={options[key] && available[key]}
        disabled={!available[key]}
        onChange={(event) =>
          setOptions((o) => ({ ...o, [key]: event.target.checked }))
        }
      />
      {label}
    </label>
  );

  const submit = () =>
    startTransition(async () => {
      const result = await create({
        startMs,
        endMs,
        options: {
          burnAnnotations: options.burnAnnotations && available.burnAnnotations,
          applyRescales: options.applyRescales && available.applyRescales,
          includePausePoints:
            options.includePausePoints && available.includePausePoints
        }
      });
      if (result.ok) {
        setError(null);
        setOpen(false);
      } else {
        setError(result.error);
      }
    });

  const toggleOpen = useCallback(() => setOpen((value) => !value), []);

  return (
    <div className={styles.export}>
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        disabled={durationMs <= 0}
        title={
          looped ? 'Export the loop as a clip' : 'Export the video as a clip'
        }
      >
        <FontAwesomeIcon icon={faScissors} /> Export clip
      </button>
      {open && (
        <div className={styles.panel} role="dialog" aria-label="Export clip">
          <h3>Export {looped ? 'loop' : 'whole video'}</h3>
          <span className={styles.range}>
            {formatMsPrecise(startMs)} – {formatMsPrecise(endMs)}
          </span>
          {option('burnAnnotations', 'Burn in annotations')}
          {option('applyRescales', 'Apply time scaling')}
          {option(
            'includePausePoints',
            `Hold ${PAUSE_HOLD_MS / 1000} s at pause points`
          )}
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <button type="button" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              disabled={pending}
              onClick={submit}
            >
              Export
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
