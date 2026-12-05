'use client';

import { useState } from 'react';
import { usePlayer } from '@/features/player/PlayerProvider';
import { formatMs } from '@/lib/time';
import { useAnnotations } from './AnnotationsProvider';
import type { Annotation } from './types';
import styles from './annotations.module.css';

export function AnnotationList() {
  const { annotations, error, clearError } = useAnnotations();

  return (
    <section className={styles.list}>
      <h2 className={styles.listTitle}>
        Annotations <span className={styles.count}>{annotations.length}</span>
      </h2>
      {error && (
        <p role="alert" className={styles.error}>
          {error}{' '}
          <button type="button" onClick={clearError}>
            Dismiss
          </button>
        </p>
      )}
      {annotations.length === 0 ? (
        <p className={styles.hint}>Drag on the video to add one.</p>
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
  const { readOnly, selectedId, select, updateNote, remove } = useAnnotations();
  const [editing, setEditing] = useState(false);
  const selected = annotation.id === selectedId;

  return (
    <li
      className={styles.item}
      data-selected={selected || undefined}
      data-pending={annotation.pending || undefined}
    >
      <button
        type="button"
        className={styles.itemBody}
        onClick={() => {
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
          action={(formData) => {
            const note = String(formData.get('note') ?? '').trim();
            if (note && note !== annotation.note) {
              updateNote(annotation.id, note);
            }
            setEditing(false);
          }}
        >
          <textarea
            name="note"
            rows={3}
            defaultValue={annotation.note}
            required
            autoFocus
            maxLength={2000}
          />
          <div className={styles.actions}>
            <button type="submit" className="primary">
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        selected &&
        !readOnly &&
        !annotation.pending && (
          <div className={styles.actions}>
            <button type="button" onClick={() => setEditing(true)}>
              Edit
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => remove(annotation.id)}
            >
              Delete
            </button>
          </div>
        )
      )}
    </li>
  );
}
