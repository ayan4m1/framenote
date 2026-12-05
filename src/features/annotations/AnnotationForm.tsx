'use client';

import { formatMs } from '@/lib/time';
import { AnnotationColorField } from './AnnotationColorField';
import { useAnnotations } from './AnnotationsProvider';
import { DEFAULT_DURATION_MS } from './AnnotationOverlay';
import styles from './annotations.module.css';

// Editor for the box the user just drew. Duration 0 makes an instant
// annotation (endMs = null).
export function AnnotationForm() {
  const { draft, setDraft, saveDraft } = useAnnotations();
  if (!draft) return null;

  const durationSeconds =
    draft.endMs === null ? 0 : (draft.endMs - draft.startMs) / 1000;

  return (
    <form
      className={styles.form}
      action={(formData) => {
        const note = String(formData.get('note') ?? '').trim();
        if (note) saveDraft(note);
      }}
    >
      <h2 className={styles.formTitle}>
        New annotation at {formatMs(draft.startMs)}
      </h2>
      <textarea
        name="note"
        rows={3}
        placeholder="What's happening here?"
        required
        autoFocus
        maxLength={2000}
      />
      <label className={styles.inline}>
        <span>Show for</span>
        <input
          type="number"
          min={0}
          step={0.5}
          value={durationSeconds}
          onChange={(event) => {
            const seconds = Math.max(0, Number(event.target.value) || 0);
            setDraft({
              ...draft,
              endMs: seconds ? draft.startMs + Math.round(seconds * 1000) : null
            });
          }}
        />
        <span>seconds</span>
      </label>
      <AnnotationColorField
        value={draft.color}
        onChange={(color) => setDraft({ ...draft, color })}
      />
      <div className={styles.actions}>
        <button type="submit" className="primary">
          Save
        </button>
        <button type="button" onClick={() => setDraft(null)}>
          Cancel
        </button>
      </div>
      <p className={styles.hint}>
        Default is {DEFAULT_DURATION_MS / 1000}s; use 0 to mark a single
        moment.
      </p>
    </form>
  );
}
