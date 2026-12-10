'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPause } from '@fortawesome/free-solid-svg-icons';
import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { usePlayer } from '@/features/player/PlayerProvider';
import { useAnnotations } from './AnnotationsProvider';
import {
  DEFAULT_ANNOTATION_COLOR,
  isVisibleAt,
  textColorOn,
  type AnnotationDraft
} from './types';
import styles from './annotations.module.css';

// Boxes smaller than this (as a fraction of the frame) count as a click,
// which toggles playback instead of starting an annotation.
const MIN_BOX = 0.01;
// Default on-screen time for a new annotation; editable in the form.
export const DEFAULT_DURATION_MS = 3000;

type Drag = { x0: number; y0: number; x1: number; y1: number; startMs: number };

function toRect({ x0, y0, x1, y1 }: Drag) {
  return {
    x: Math.min(x0, x1),
    y: Math.min(y0, y1),
    width: Math.abs(x1 - x0),
    height: Math.abs(y1 - y0)
  };
}

function boxStyle(
  box: { x: number; y: number; width: number; height: number },
  color = DEFAULT_ANNOTATION_COLOR
) {
  return {
    left: `${box.x * 100}%`,
    top: `${box.y * 100}%`,
    width: `${box.width * 100}%`,
    height: `${box.height * 100}%`,
    '--annotation-color': color,
    '--annotation-text': textColorOn(color)
  } as CSSProperties;
}

// Sits exactly over the <video> (the stage has the video's aspect ratio), so
// pointer positions map straight to normalized frame coordinates.
export function AnnotationOverlay() {
  const { currentMs, haltedAtMs, pause, toggle } = usePlayer();
  const {
    annotations,
    readOnly,
    selectedId,
    select,
    draft,
    setDraft,
    colorOf
  } = useAnnotations();
  const overlay = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const pointAt = (event: PointerEvent) => {
    const rect = overlay.current!.getBoundingClientRect();
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    return {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height)
    };
  };

  const visible = annotations.filter((a) => isVisibleAt(a, currentMs));

  return (
    <div
      ref={overlay}
      className={styles.overlay}
      data-readonly={readOnly || undefined}
      onPointerDown={(event) => {
        if (event.button !== 0) {
          return;
        }
        const { x, y } = pointAt(event);
        event.currentTarget.setPointerCapture(event.pointerId);
        setDrag({ x0: x, y0: y, x1: x, y1: y, startMs: currentMs });
      }}
      onPointerMove={(event) => {
        if (!drag || readOnly) {
          return;
        }
        const { x, y } = pointAt(event);
        const next = { ...drag, x1: x, y1: y };
        const { width, height } = toRect(next);
        if (width > MIN_BOX || height > MIN_BOX) {
          pause();
        }
        setDrag(next);
      }}
      onPointerUp={() => {
        if (!drag) {
          return;
        }
        const rect = toRect(drag);
        setDrag(null);
        if (readOnly || rect.width < MIN_BOX || rect.height < MIN_BOX) {
          toggle();
          return;
        }
        const next: AnnotationDraft = {
          ...rect,
          startMs: drag.startMs,
          endMs: drag.startMs + DEFAULT_DURATION_MS,
          color: DEFAULT_ANNOTATION_COLOR
        };
        select(null);
        setDraft(next);
      }}
    >
      {visible.map((annotation) => (
        <button
          key={annotation.id}
          type="button"
          className={styles.box}
          data-selected={annotation.id === selectedId || undefined}
          data-pending={annotation.pending || undefined}
          style={boxStyle(annotation, colorOf(annotation))}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() =>
            select(annotation.id === selectedId ? null : annotation.id)
          }
        >
          <span className={styles.boxLabel}>{annotation.note}</span>
        </button>
      ))}
      {haltedAtMs !== null && !drag && !draft && (
        <div className={styles.halted}>
          <FontAwesomeIcon icon={faPause} /> Paused · click to continue
        </div>
      )}
      {draft && (
        <div
          className={styles.box}
          data-draft
          style={boxStyle(draft, draft.color)}
        />
      )}
      {drag && !readOnly && (
        <div className={styles.box} data-draft style={boxStyle(toRect(drag))} />
      )}
    </div>
  );
}
