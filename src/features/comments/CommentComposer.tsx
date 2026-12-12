'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faComment } from '@fortawesome/free-solid-svg-icons';
import { useEffect } from 'react';
import { usePlayer } from '@/features/player/PlayerProvider';
import { formatMsPrecise } from '@/lib/time';
import { useComments } from './CommentsProvider';
import { submitOnModEnter } from './submitOnModEnter';
import annotationStyles from '@/features/annotations/annotations.module.css';
import styles from './comments.module.css';

// Remembers a guest's name between visits. Storage can be unavailable
// (private windows, blocked site data), so every access is guarded.
const NAME_KEY = 'framenote:comment-name';

function readName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Not remembered; the field still works for this visit.
  }
}

// Sits under the player and posts at the playhead time as of submitting,
// which the placeholder tracks as it moves.
export function CommentComposer() {
  const { currentMs } = usePlayer();
  const {
    canPost,
    askName,
    nameRef,
    nameError,
    clearNameError,
    getName,
    error,
    composerRef,
    create
  } = useComments();

  // Filled after mount, since the server can't read localStorage.
  useEffect(() => {
    if (nameRef.current) {
      nameRef.current.value = readName();
    }
  }, [nameRef]);

  if (!canPost) {
    return null;
  }

  return (
    <section>
      <h2 className={annotationStyles.listTitle}>Leave a comment</h2>
      <form
        className={styles.composer}
        onSubmit={(event) => {
          event.preventDefault();
          const field = composerRef.current;
          const body = field?.value.trim() ?? '';
          if (!field || !body) {
            return;
          }
          const name = getName();
          if (name === null) {
            return;
          }
          create({ atMs: Math.round(currentMs), body }, name);
          field.value = '';
        }}
      >
        {askName && (
          <label className={styles.nameField}>
            Your name
            <input
              ref={nameRef}
              maxLength={60}
              autoComplete="name"
              aria-invalid={nameError || undefined}
              onChange={(event) => {
                clearNameError();
                saveName(event.target.value.trim());
              }}
            />
          </label>
        )}
        {nameError && (
          <p role="alert" className={annotationStyles.error}>
            Enter your name to comment.
          </p>
        )}
        <textarea
          ref={composerRef}
          rows={3}
          maxLength={2000}
          placeholder={`Comment at ${formatMsPrecise(currentMs)}`}
          aria-label="New comment"
          onKeyDown={submitOnModEnter}
        />
        <div className={styles.composerActions}>
          <button type="submit" className="primary">
            <FontAwesomeIcon icon={faComment} /> Comment at{' '}
            {formatMsPrecise(currentMs)}
          </button>
          <span className={annotationStyles.hint}>
            Press C to start a comment, Ctrl+Enter to post.
          </span>
        </div>
      </form>
      {error && (
        <p role="alert" className={annotationStyles.error}>
          {error}
        </p>
      )}
    </section>
  );
}
