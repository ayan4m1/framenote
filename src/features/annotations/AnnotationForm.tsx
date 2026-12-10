'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import { AnnotationColorField } from './AnnotationColorField';
import { useAnnotations } from './AnnotationsProvider';
import { DEFAULT_DURATION_MS } from './AnnotationOverlay';
import {
  AnnotationTimingFields,
  preventInvalidTiming,
  readTiming
} from './AnnotationTimingFields';
import styles from './annotations.module.css';

// Editor for the box the user just drew.
export function AnnotationForm() {
  const { draft, setDraft, saveDraft } = useAnnotations();
  if (!draft) {
    return null;
  }

  return (
    <form
      className={styles.form}
      onSubmit={preventInvalidTiming}
      action={(formData) => {
        const note = String(formData.get('note') ?? '').trim();
        // Read the fields directly in case one was typed in but not committed.
        const timing = readTiming(formData);
        if (note && timing) {
          saveDraft({ note, ...timing });
        }
      }}
    >
      <h2 className={styles.formTitle}>New annotation</h2>
      <AnnotationTimingFields
        startMs={draft.startMs}
        endMs={draft.endMs}
        onChange={(timing) => setDraft({ ...draft, ...timing })}
      />
      <textarea
        name="note"
        rows={3}
        placeholder="What's happening here?"
        required
        autoFocus
        maxLength={2000}
      />
      <AnnotationColorField
        value={draft.color}
        onChange={(color) => setDraft({ ...draft, color })}
      />
      <div className={styles.actions}>
        <button type="submit" className="primary">
          <FontAwesomeIcon icon={faCheck} /> Save
        </button>
        <button type="button" onClick={() => setDraft(null)}>
          <FontAwesomeIcon icon={faXmark} /> Cancel
        </button>
      </div>
      <p className={styles.hint}>
        Times are hh:mm:ss.fff. Default duration is {DEFAULT_DURATION_MS / 1000}
        s; use 0 to mark a single moment.
      </p>
    </form>
  );
}
