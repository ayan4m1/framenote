'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck,
  faFont,
  faPause,
  faPen,
  faTrash,
  faXmark
} from '@fortawesome/free-solid-svg-icons';
import { useState, type CSSProperties } from 'react';
import { useDrawings } from '@/features/drawings/DrawingsProvider';
import { usePausePoints } from '@/features/pause-points/PausePointsProvider';
import { usePlayer } from '@/features/player/PlayerProvider';
import { formatMs } from '@/lib/time';
import { AnnotationColorField } from './AnnotationColorField';
import { useAnnotations } from './AnnotationsProvider';
import {
  AnnotationTimingFields,
  preventInvalidTiming,
  readTiming
} from './AnnotationTimingFields';
import type { Annotation, AnnotationPatch } from './types';
import styles from './annotations.module.css';

export function AnnotationList() {
  const { annotations, readOnly, placing, setPlacing, draft, error } =
    useAnnotations();
  const drawings = useDrawings();

  return (
    <section className={styles.list}>
      <h2 className={styles.listTitle}>
        Annotations <span className={styles.count}>{annotations.length}</span>
      </h2>
      {!readOnly &&
        !draft &&
        (placing ? (
          <div className={styles.placing}>
            <p className={styles.hint}>Drag on the video to place the box.</p>
            <button type="button" onClick={() => setPlacing(false)}>
              <FontAwesomeIcon icon={faXmark} /> Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={styles.add}
            onClick={() => {
              // One thing at a time: close any open drawing.
              if (drawings.editing) {
                drawings.cancel();
              }
              setPlacing(true);
            }}
          >
            <FontAwesomeIcon icon={faFont} /> Add text annotation
          </button>
        ))}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {annotations.length === 0 ? (
        <p className={styles.hint}>Mark a region of the video with a note.</p>
      ) : (
        <ol>
          {annotations.map((annotation) => (
            <AnnotationItem key={annotation.id} annotation={annotation} />
          ))}
        </ol>
      )}
    </section>
  );
}

function AnnotationItem({ annotation }: { annotation: Annotation }) {
  const { seek, pause } = usePlayer();
  const {
    readOnly,
    selectedId,
    select,
    update,
    remove,
    colorOf,
    previewColor
  } = useAnnotations();
  const pausePoints = usePausePoints();
  const [editing, setEditing] = useState(false);
  const [color, setColor] = useState(annotation.color);
  const [timing, setTiming] = useState({
    startMs: annotation.startMs,
    endMs: annotation.endMs
  });
  const selected = annotation.id === selectedId;

  return (
    <li
      className={styles.item}
      data-selected={selected || undefined}
      data-pending={annotation.pending || undefined}
      style={{ '--annotation-color': colorOf(annotation) } as CSSProperties}
    >
      <button
        type="button"
        className={styles.itemBody}
        onClick={() => {
          if (selected) {
            select(null);
            return;
          }
          pause();
          seek(annotation.startMs);
          select(annotation.id);
        }}
      >
        <span className={styles.itemTime}>
          {formatMs(annotation.startMs)}
          {annotation.endMs !== null && ` – ${formatMs(annotation.endMs)}`}
        </span>
        {!editing && <span className={styles.itemNote}>{annotation.note}</span>}
      </button>

      {editing ? (
        <form
          className={styles.form}
          onSubmit={preventInvalidTiming}
          action={(formData) => {
            const note = String(formData.get('note') ?? '').trim();
            // Read the fields directly in case one was typed in but not committed.
            const submitted = readTiming(formData);
            if (!submitted) {
              return;
            }
            const patch: AnnotationPatch = {};
            if (note && note !== annotation.note) {
              patch.note = note;
            }
            if (color !== annotation.color) {
              patch.color = color;
            }
            if (
              submitted.startMs !== annotation.startMs ||
              submitted.endMs !== annotation.endMs
            ) {
              Object.assign(patch, submitted);
            }
            if (Object.keys(patch).length) {
              update(annotation.id, patch);
            }
            previewColor(null);
            setEditing(false);
          }}
        >
          <AnnotationTimingFields
            startMs={timing.startMs}
            endMs={timing.endMs}
            onChange={setTiming}
          />
          <textarea
            name="note"
            rows={3}
            defaultValue={annotation.note}
            required
            autoFocus
            maxLength={2000}
          />
          <AnnotationColorField
            value={color}
            onChange={(next) => {
              setColor(next);
              previewColor({ id: annotation.id, color: next });
            }}
          />
          <div className={styles.actions}>
            <button type="submit" className="primary">
              <FontAwesomeIcon icon={faCheck} /> Save
            </button>
            <button
              type="button"
              onClick={() => {
                previewColor(null);
                setEditing(false);
              }}
            >
              <FontAwesomeIcon icon={faXmark} /> Cancel
            </button>
          </div>
        </form>
      ) : (
        !readOnly &&
        !annotation.pending && (
          <div className={styles.itemActions}>
            {selected && !pausePoints.readOnly && (
              <button
                type="button"
                aria-label="Add pause point at start"
                title="Add pause point at start"
                disabled={pausePoints.pausePoints.some(
                  (p) => p.atMs === annotation.startMs
                )}
                onClick={() => pausePoints.add(annotation.startMs)}
              >
                <FontAwesomeIcon icon={faPause} />
              </button>
            )}
            <button
              type="button"
              aria-label="Edit"
              title="Edit"
              onClick={() => {
                setColor(annotation.color);
                setTiming({
                  startMs: annotation.startMs,
                  endMs: annotation.endMs
                });
                setEditing(true);
              }}
            >
              <FontAwesomeIcon icon={faPen} />
            </button>
            <button
              type="button"
              className="danger"
              aria-label="Delete"
              title="Delete"
              onClick={() => remove(annotation.id)}
            >
              <FontAwesomeIcon icon={faTrash} />
            </button>
          </div>
        )
      )}
    </li>
  );
}
