'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck,
  faReply,
  faRotateLeft,
  faTrash
} from '@fortawesome/free-solid-svg-icons';
import { useState } from 'react';
import { usePlayer } from '@/features/player/PlayerProvider';
import { formatMsPrecise } from '@/lib/time';
import { useComments } from './CommentsProvider';
import { submitOnModEnter } from './submitOnModEnter';
import type { Comment } from './types';
import annotationStyles from '@/features/annotations/annotations.module.css';
import styles from './comments.module.css';

export function CommentPanel() {
  const { comments, canPost } = useComments();
  const [showResolved, setShowResolved] = useState(false);

  if (!canPost && comments.length === 0) {
    return null;
  }

  const resolvedCount = comments.filter((c) => c.resolved).length;
  const shown = showResolved ? comments : comments.filter((c) => !c.resolved);

  return (
    <section className={annotationStyles.list}>
      <h2 className={annotationStyles.listTitle}>
        Comments{' '}
        <span className={annotationStyles.count}>
          {comments.length - resolvedCount}
        </span>
      </h2>
      {shown.length === 0 ? (
        <p className={annotationStyles.hint}>
          {comments.length === 0
            ? 'No comments yet. Pause where something needs attention and leave one above.'
            : 'All comments are resolved.'}
        </p>
      ) : (
        <ol>
          {shown.map((comment) => (
            <CommentItem key={comment.id} comment={comment} />
          ))}
        </ol>
      )}
      {resolvedCount > 0 && (
        <button
          type="button"
          className={styles.toggleResolved}
          onClick={() => setShowResolved((show) => !show)}
        >
          {showResolved ? 'Hide' : 'Show'} resolved ({resolvedCount})
        </button>
      )}
    </section>
  );
}

function CommentItem({ comment }: { comment: Comment }) {
  const { seek, pause } = usePlayer();
  const { canModerate, canPost, getName, setResolved, remove, reply } =
    useComments();
  const [replying, setReplying] = useState(false);

  return (
    <li
      className={`${annotationStyles.item} ${styles.comment}`}
      data-pending={comment.pending || undefined}
      data-resolved={comment.resolved || undefined}
    >
      <button
        type="button"
        className={annotationStyles.itemBody}
        onClick={() => {
          pause();
          seek(comment.atMs);
        }}
      >
        <span className={annotationStyles.itemTime}>
          {formatMsPrecise(comment.atMs)} · {comment.authorName}
          {comment.resolved && ' · resolved'}
        </span>
        <span className={annotationStyles.itemNote}>{comment.body}</span>
      </button>
      {canModerate && !comment.pending && (
        <div className={annotationStyles.itemActions}>
          <button
            type="button"
            aria-label={comment.resolved ? 'Reopen' : 'Resolve'}
            title={comment.resolved ? 'Reopen' : 'Resolve'}
            onClick={() => setResolved(comment.id, !comment.resolved)}
          >
            <FontAwesomeIcon icon={comment.resolved ? faRotateLeft : faCheck} />
          </button>
          <button
            type="button"
            className="danger"
            aria-label="Delete"
            title="Delete"
            onClick={() => remove(comment.id)}
          >
            <FontAwesomeIcon icon={faTrash} />
          </button>
        </div>
      )}

      {comment.replies.length > 0 && (
        <ol className={styles.replies}>
          {comment.replies.map((r) => (
            <li
              key={r.id}
              className={styles.reply}
              data-pending={r.pending || undefined}
            >
              <span className={annotationStyles.itemTime}>{r.authorName}</span>
              <span className={annotationStyles.itemNote}>{r.body}</span>
              {canModerate && !r.pending && (
                <button
                  type="button"
                  className={`danger ${styles.replyDelete}`}
                  aria-label="Delete reply"
                  title="Delete reply"
                  onClick={() => remove(r.id)}
                >
                  <FontAwesomeIcon icon={faTrash} />
                </button>
              )}
            </li>
          ))}
        </ol>
      )}

      {canPost &&
        !comment.pending &&
        (replying ? (
          <form
            className={styles.composer}
            onSubmit={(event) => {
              event.preventDefault();
              const field = event.currentTarget.elements.namedItem('body');
              if (!(field instanceof HTMLTextAreaElement)) {
                return;
              }
              const body = field.value.trim();
              if (!body) {
                return;
              }
              const name = getName();
              if (name === null) {
                return;
              }
              reply(comment.id, body, name);
              setReplying(false);
            }}
          >
            <textarea
              name="body"
              rows={2}
              maxLength={2000}
              placeholder="Reply"
              aria-label="Reply"
              autoFocus
              onKeyDown={submitOnModEnter}
            />
            <div className={annotationStyles.actions}>
              <button type="submit" className="primary">
                <FontAwesomeIcon icon={faReply} /> Reply
              </button>
              <button type="button" onClick={() => setReplying(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className={styles.replyToggle}
            onClick={() => setReplying(true)}
          >
            <FontAwesomeIcon icon={faReply} /> Reply
          </button>
        ))}
    </li>
  );
}
