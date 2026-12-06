'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPause, faTrash, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useState } from 'react';
import { Accordion } from '@/components/Accordion';
import { usePlayer } from '@/features/player/PlayerProvider';
import { formatMsPrecise, parseTime } from '@/lib/time';
import { usePausePoints } from './PausePointsProvider';
import annotationStyles from '@/features/annotations/annotations.module.css';
import styles from './pause-points.module.css';

export function PausePointPanel() {
  const { seek, pause } = usePlayer();
  const { pausePoints, readOnly, error, clearError, remove } = usePausePoints();

  if (readOnly && pausePoints.length === 0) return null;

  const heading = (
    <>
      Pause points{' '}
      <span className={annotationStyles.count}>{pausePoints.length}</span>
    </>
  );

  return (
    <section className={annotationStyles.list}>
      {readOnly ? (
        <h2 className={annotationStyles.listTitle}>{heading}</h2>
      ) : (
        <Accordion
          heading={heading}
          headingClassName={annotationStyles.listTitle}
        >
          <AddPausePointForm />
        </Accordion>
      )}
      {error && (
        <p role="alert" className={annotationStyles.error}>
          {error}{' '}
          <button type="button" onClick={clearError}>
            <FontAwesomeIcon icon={faXmark} /> Dismiss
          </button>
        </p>
      )}
      {pausePoints.length === 0 ? (
        <p className={annotationStyles.hint}>
          Playback stops at each pause point until the video is clicked.
        </p>
      ) : (
        <ol>
          {pausePoints.map((pausePoint) => (
            <li
              key={pausePoint.id}
              className={`${annotationStyles.item} ${styles.item}`}
              data-pending={pausePoint.pending || undefined}
            >
              <button
                type="button"
                className={annotationStyles.itemBody}
                onClick={() => {
                  pause();
                  seek(pausePoint.atMs);
                }}
              >
                <span className={styles.time}>
                  {formatMsPrecise(pausePoint.atMs)}
                </span>
              </button>
              {!readOnly && !pausePoint.pending && (
                <button
                  type="button"
                  className="danger"
                  aria-label="Delete"
                  title="Delete"
                  onClick={() => remove(pausePoint.id)}
                >
                  <FontAwesomeIcon icon={faTrash} />
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// The field follows the player; typing overrides it until the player time
// next changes (playback or a seek).
function AddPausePointForm() {
  const { currentMs } = usePlayer();
  const { add } = usePausePoints();
  const [edit, setEdit] = useState<{ text: string; atMs: number } | null>(null);
  const [invalid, setInvalid] = useState(false);

  const text =
    edit && edit.atMs === currentMs ? edit.text : formatMsPrecise(currentMs);

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const atMs = parseTime(text);
        if (atMs === null) {
          setInvalid(true);
          return;
        }
        setEdit(null);
        add(atMs);
      }}
    >
      <div className={annotationStyles.actions}>
        <input
          className={styles.timeInput}
          value={text}
          onChange={(event) => {
            setInvalid(false);
            setEdit({ text: event.target.value, atMs: currentMs });
          }}
          aria-label="Pause point time"
          aria-invalid={invalid || undefined}
          spellCheck={false}
        />
        <button type="submit" className="primary">
          <FontAwesomeIcon icon={faPause} /> Add pause
        </button>
      </div>
      {invalid && (
        <p role="alert" className={annotationStyles.error}>
          Use a time like 1:23.500 or 83.5.
        </p>
      )}
    </form>
  );
}
