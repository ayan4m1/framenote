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
// which toggles playback instead of placing an annotation.
const MIN_BOX = 0.01;
// Default on-screen time for a new annotation; editable in the form.
export const DEFAULT_DURATION_MS = 2000;

type Drag = { x0: number; y0: number; x1: number; y1: number; startMs: number };

type Box = { x: number; y: number; width: number; height: number };

// What a pointer-down on a saved box grabbed: the body moves it, the right
// and bottom borders (and their shared corner) resize it.
type Grip = 'move' | 'right' | 'bottom' | 'corner';

// An existing box being moved or resized. `grabX`/`grabY` is where the
// pointer went down; `box` is its current (unsaved) position and size.
type Move = {
  id: number;
  grip: Grip;
  grabX: number;
  grabY: number;
  origin: Box;
  box: Box;
  moved: boolean;
};

function dragBox({ grip, origin }: Move, dx: number, dy: number): Box {
  const clamp = (n: number, min: number, max: number) =>
    Math.min(max, Math.max(min, n));
  if (grip === 'move') {
    return {
      ...origin,
      x: clamp(origin.x + dx, 0, 1 - origin.width),
      y: clamp(origin.y + dy, 0, 1 - origin.height)
    };
  }
  const resizeX = grip === 'right' || grip === 'corner';
  const resizeY = grip === 'bottom' || grip === 'corner';
  return {
    ...origin,
    width: resizeX
      ? clamp(origin.width + dx, MIN_BOX, 1 - origin.x)
      : origin.width,
    height: resizeY
      ? clamp(origin.height + dy, MIN_BOX, 1 - origin.y)
      : origin.height
  };
}

function toRect({ x0, y0, x1, y1 }: Drag) {
  return {
    x: Math.min(x0, x1),
    y: Math.min(y0, y1),
    width: Math.abs(x1 - x0),
    height: Math.abs(y1 - y0)
  };
}

function boxStyle(box: Box, color = DEFAULT_ANNOTATION_COLOR) {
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
    placing,
    setPlacing,
    draft,
    setDraft,
    colorOf,
    update
  } = useAnnotations();
  const overlay = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [move, setMove] = useState<Move | null>(null);
  // Set when a move ends so the click that follows doesn't toggle selection.
  const justMoved = useRef(false);

  const pointAt = (event: PointerEvent) => {
    const rect = overlay.current!.getBoundingClientRect();
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    return {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height)
    };
  };

  const visible = annotations.filter((a) => isVisibleAt(a, currentMs));
  // Dragging draws a box only after "Add text annotation" was clicked.
  const creating = placing && !readOnly;

  return (
    <div
      ref={overlay}
      className={styles.overlay}
      data-readonly={readOnly || undefined}
      data-placing={creating || undefined}
      onPointerDown={(event) => {
        if (event.button !== 0) {
          return;
        }
        const { x, y } = pointAt(event);
        event.currentTarget.setPointerCapture(event.pointerId);
        setDrag({ x0: x, y0: y, x1: x, y1: y, startMs: currentMs });
      }}
      onPointerMove={(event) => {
        if (!drag || !creating) {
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
        if (!creating) {
          toggle();
          return;
        }
        if (rect.width < MIN_BOX || rect.height < MIN_BOX) {
          return;
        }
        const next: AnnotationDraft = {
          ...rect,
          startMs: drag.startMs,
          endMs: drag.startMs + DEFAULT_DURATION_MS,
          color: DEFAULT_ANNOTATION_COLOR
        };
        select(null);
        setPlacing(false);
        setDraft(next);
      }}
    >
      {visible.map((annotation) => {
        const moving = move?.id === annotation.id ? move : null;
        const editable = !readOnly && !annotation.pending;
        return (
          <button
            key={annotation.id}
            type="button"
            className={styles.box}
            data-selected={annotation.id === selectedId || undefined}
            data-pending={annotation.pending || undefined}
            data-grip={moving?.grip}
            style={boxStyle(
              moving ? moving.box : annotation,
              colorOf(annotation)
            )}
            onPointerDown={(event) => {
              event.stopPropagation();
              justMoved.current = false;
              if (event.button !== 0 || !editable) {
                return;
              }
              const { x, y } = pointAt(event);
              const handle = (event.target as HTMLElement).closest<HTMLElement>(
                '[data-handle]'
              );
              const origin = {
                x: annotation.x,
                y: annotation.y,
                width: annotation.width,
                height: annotation.height
              };
              event.currentTarget.setPointerCapture(event.pointerId);
              setMove({
                id: annotation.id,
                grip: (handle?.dataset.handle as Grip | undefined) ?? 'move',
                grabX: x,
                grabY: y,
                origin,
                box: origin,
                moved: false
              });
            }}
            onPointerMove={(event) => {
              if (!moving) {
                return;
              }
              const { x, y } = pointAt(event);
              const dx = x - moving.grabX;
              const dy = y - moving.grabY;
              const moved =
                moving.moved ||
                Math.abs(dx) > MIN_BOX ||
                Math.abs(dy) > MIN_BOX;
              if (!moved) {
                return;
              }
              pause();
              setMove({ ...moving, box: dragBox(moving, dx, dy), moved });
            }}
            onPointerUp={() => {
              if (!moving) {
                return;
              }
              setMove(null);
              if (!moving.moved) {
                return;
              }
              justMoved.current = true;
              update(annotation.id, moving.box);
            }}
            onPointerCancel={() => setMove(null)}
            onClick={() => {
              if (justMoved.current) {
                justMoved.current = false;
                return;
              }
              select(annotation.id === selectedId ? null : annotation.id);
            }}
          >
            <span className={styles.boxLabel}>{annotation.note}</span>
            {editable && (
              <>
                <span className={styles.handle} data-handle="right" />
                <span className={styles.handle} data-handle="bottom" />
                <span className={styles.handle} data-handle="corner" />
              </>
            )}
          </button>
        );
      })}
      {haltedAtMs !== null && !creating && !draft && (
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
      {drag && creating && (
        <div className={styles.box} data-draft style={boxStyle(toRect(drag))} />
      )}
    </div>
  );
}
