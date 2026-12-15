'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck,
  faEraser,
  faPaintbrush,
  faPen,
  faTrash,
  faXmark
} from '@fortawesome/free-solid-svg-icons';
import type { CSSProperties } from 'react';
import { AnnotationColorField } from '@/features/annotations/AnnotationColorField';
import {
  AnnotationTimingFields,
  preventInvalidTiming,
  readTiming
} from '@/features/annotations/AnnotationTimingFields';
import annotationStyles from '@/features/annotations/annotations.module.css';
import { usePlayer } from '@/features/player/PlayerProvider';
import { formatMs } from '@/lib/time';
import { STROKE_WIDTH, useDrawings } from './DrawingsProvider';
import type { Drawing } from './types';
import styles from './drawings.module.css';

export function DrawingPanel() {
  const { drawings, readOnly, editing, error, start } = useDrawings();

  if (readOnly && drawings.length === 0) {
    return null;
  }

  return (
    <section className={annotationStyles.list}>
      <h2 className={annotationStyles.listTitle}>
        Drawings{' '}
        <span className={annotationStyles.count}>{drawings.length}</span>
      </h2>
      {!readOnly &&
        (editing ? (
          <DrawingForm />
        ) : (
          <button type="button" className={styles.add} onClick={() => start()}>
            <FontAwesomeIcon icon={faPaintbrush} /> Add drawn annotation
          </button>
        ))}
      {error && (
        <p role="alert" className={annotationStyles.error}>
          {error}
        </p>
      )}
      {drawings.length === 0 ? (
        <p className={annotationStyles.hint}>
          Draw freehand marks over the video.
        </p>
      ) : (
        <ol>
          {drawings.map((drawing) => (
            <DrawingItem key={drawing.id} drawing={drawing} />
          ))}
        </ol>
      )}
    </section>
  );
}

// Brush settings, timing and color for the drawing open on the canvas.
function DrawingForm() {
  const { editing, edit, strokeWidth, setStrokeWidth, clear, cancel, save } =
    useDrawings();
  if (!editing) {
    return null;
  }

  return (
    <form
      className={`${annotationStyles.form} ${styles.form}`}
      onSubmit={preventInvalidTiming}
      action={(formData) => {
        // Read the fields directly in case one was typed in but not committed.
        const timing = readTiming(formData);
        if (timing) {
          void save(timing);
        }
      }}
    >
      <h3 className={annotationStyles.formTitle}>
        {editing.id === null ? 'New drawing' : 'Edit drawing'}
      </h3>
      <AnnotationTimingFields
        startMs={editing.startMs}
        endMs={editing.endMs}
        onChange={edit}
      />
      <AnnotationColorField
        value={editing.color}
        onChange={(color) => edit({ color })}
      />
      <label className={styles.strokeField}>
        <span>Stroke</span>
        <span className={annotationStyles.inline}>
          <input
            type="range"
            min={STROKE_WIDTH.min}
            max={STROKE_WIDTH.max}
            value={strokeWidth}
            onChange={(event) => setStrokeWidth(Number(event.target.value))}
          />
          <span className={styles.strokeValue}>{strokeWidth} px</span>
        </span>
      </label>
      <div className={annotationStyles.actions}>
        <button type="submit" className="primary" disabled={!editing.hasInk}>
          <FontAwesomeIcon icon={faCheck} /> Save
        </button>
        <button type="button" onClick={clear} disabled={!editing.hasInk}>
          <FontAwesomeIcon icon={faEraser} /> Clear
        </button>
        <button type="button" onClick={cancel}>
          <FontAwesomeIcon icon={faXmark} /> Cancel
        </button>
      </div>
      <p className={annotationStyles.hint}>
        Draw on the video. Nothing is saved until you click Save.
      </p>
    </form>
  );
}

function DrawingItem({ drawing }: { drawing: Drawing }) {
  const { seek, pause } = usePlayer();
  const { readOnly, editing, start, remove } = useDrawings();
  const open = editing?.id === drawing.id;

  return (
    <li
      className={`${annotationStyles.item} ${styles.item}`}
      data-selected={open || undefined}
      data-pending={drawing.pending || undefined}
      style={{ '--annotation-color': drawing.color } as CSSProperties}
    >
      <button
        type="button"
        className={`${annotationStyles.itemBody} ${styles.itemBody}`}
        onClick={() => {
          pause();
          seek(drawing.startMs);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.thumb} src={drawing.url} alt="" />
        <span className={annotationStyles.itemTime}>
          {formatMs(drawing.startMs)}
          {drawing.endMs !== null && ` – ${formatMs(drawing.endMs)}`}
        </span>
      </button>
      {!readOnly && !drawing.pending && !editing && (
        <div className={annotationStyles.itemActions}>
          <button
            type="button"
            aria-label="Edit"
            title="Edit"
            onClick={() => start(drawing)}
          >
            <FontAwesomeIcon icon={faPen} />
          </button>
          <button
            type="button"
            className="danger"
            aria-label="Delete"
            title="Delete"
            onClick={() => remove(drawing.id)}
          >
            <FontAwesomeIcon icon={faTrash} />
          </button>
        </div>
      )}
    </li>
  );
}
