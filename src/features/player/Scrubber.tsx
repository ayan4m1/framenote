'use client';

import { Fragment, useRef, useState, type PointerEvent } from 'react';
import { mediaUrl, SPRITE } from '@/lib/media';
import { formatMs } from '@/lib/time';
import { usePlayer } from './PlayerProvider';
import styles from './player.module.css';

export type ScrubberMarker = {
  id: number;
  startMs: number;
  endMs: number;
  color?: string;
  selected?: boolean;
};

export type ScrubberPausePoint = { id: number; atMs: number };

export type ScrubberRange = { id: number; startMs: number; endMs: number };

export type ScrubberComment = { id: number; atMs: number; resolved: boolean };

type MarkerEdge = 'start' | 'end';

const THUMB_COUNT = SPRITE.columns * SPRITE.rows;

export function Scrubber({
  videoId,
  aspectRatio,
  markers = [],
  onMarkerClick,
  onMarkerResize,
  pausePoints = [],
  onPausePointClick,
  onPausePointMove,
  timeRescales = [],
  comments = [],
  onCommentClick
}: {
  videoId: string;
  aspectRatio: number;
  markers?: ScrubberMarker[];
  onMarkerClick?: (id: number) => void;
  /** Enables dragging a marker's ends; called once, when the drag ends. */
  onMarkerResize?: (
    id: number,
    range: { startMs: number; endMs: number }
  ) => void;
  pausePoints?: ScrubberPausePoint[];
  onPausePointClick?: (id: number) => void;
  /** Enables dragging pause points; called once, when the drag ends. */
  onPausePointMove?: (id: number, atMs: number) => void;
  timeRescales?: ScrubberRange[];
  comments?: ScrubberComment[];
  onCommentClick?: (id: number) => void;
}) {
  const { currentMs, durationMs, seek, pause, loop, fps } = usePlayer();
  const track = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);
  // The marker whose end is being dragged, drawn with its in-progress range.
  const [resize, setResize] = useState<{
    id: number;
    edge: MarkerEdge;
    startMs: number;
    endMs: number;
  } | null>(null);

  // The pause point being dragged. It only counts as a drag (rather than a
  // click) once the pointer has moved a few pixels.
  const [move, setMove] = useState<{
    id: number;
    atMs: number;
    fromX: number;
    moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);

  const fractionAt = (event: PointerEvent) => {
    const rect = track.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  };

  // Moves the dragged end, keeping at least one frame between the two, and
  // seeks there so the frame under the edge is on screen.
  const dragEdge = (event: PointerEvent) => {
    if (!resize) {
      return;
    }
    const ms = Math.round(fractionAt(event) * durationMs);
    const minMs = Math.ceil(1000 / fps);
    const next =
      resize.edge === 'start'
        ? {
            ...resize,
            startMs: Math.max(0, Math.min(ms, resize.endMs - minMs))
          }
        : {
            ...resize,
            endMs: Math.min(durationMs, Math.max(ms, resize.startMs + minMs))
          };
    setResize(next);
    seek(next.edge === 'start' ? next.startMs : next.endMs);
  };

  const percent = (ms: number) =>
    durationMs ? `${(Math.min(ms, durationMs) / durationMs) * 100}%` : '0%';

  return (
    <div
      ref={track}
      className={styles.scrubber}
      onPointerDown={(event) => {
        dragging.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        seek(fractionAt(event) * durationMs);
      }}
      onPointerMove={(event) => {
        const fraction = fractionAt(event);
        setHover(fraction);
        if (dragging.current) {
          seek(fraction * durationMs);
        }
      }}
      onPointerUp={() => (dragging.current = false)}
      onPointerLeave={() => setHover(null)}
    >
      {loop.aMs !== null && (
        <div
          className={styles.loopRange}
          data-open={loop.bMs === null || undefined}
          style={{
            left: percent(loop.aMs),
            width: `max(2px, calc(${percent(loop.bMs ?? loop.aMs)} - ${percent(loop.aMs)}))`
          }}
        />
      )}
      <div className={styles.rail} />
      <div className={styles.played} style={{ width: percent(currentMs) }} />

      {markers.map((marker) => {
        const { startMs, endMs } = resize?.id === marker.id ? resize : marker;
        const handle = (edge: MarkerEdge) => (
          <span
            className={styles.markerHandle}
            style={{ left: percent(edge === 'start' ? startMs : endMs) }}
            onPointerDown={(event) => {
              event.stopPropagation();
              event.currentTarget.setPointerCapture(event.pointerId);
              pause();
              setResize({ id: marker.id, edge, startMs, endMs });
              seek(edge === 'start' ? startMs : endMs);
            }}
            onPointerMove={dragEdge}
            onPointerUp={() => {
              if (!resize) {
                return;
              }
              setResize(null);
              if (
                resize.startMs !== marker.startMs ||
                resize.endMs !== marker.endMs
              ) {
                onMarkerResize?.(marker.id, {
                  startMs: resize.startMs,
                  endMs: resize.endMs
                });
              }
            }}
            onPointerCancel={() => setResize(null)}
            aria-hidden
          />
        );

        return (
          <Fragment key={marker.id}>
            <button
              type="button"
              className={styles.marker}
              data-selected={marker.selected || undefined}
              style={{
                left: percent(startMs),
                background: marker.color,
                width: `max(4px, calc(${percent(endMs)} - ${percent(startMs)}))`
              }}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => onMarkerClick?.(marker.id)}
              aria-label={`Annotation at ${formatMs(startMs)}`}
            />
            {onMarkerResize && handle('start')}
            {onMarkerResize && handle('end')}
          </Fragment>
        );
      })}

      {timeRescales.map((range) => (
        <div
          key={range.id}
          className={styles.timeRescale}
          style={{
            left: percent(range.startMs),
            width: `max(4px, calc(${percent(range.endMs)} - ${percent(range.startMs)}))`
          }}
        />
      ))}

      {pausePoints.map((pausePoint) => {
        const atMs =
          move?.id === pausePoint.id && move.moved
            ? move.atMs
            : pausePoint.atMs;

        return (
          <button
            key={pausePoint.id}
            type="button"
            className={styles.pausePoint}
            data-draggable={onPausePointMove ? true : undefined}
            style={{ left: percent(atMs) }}
            onPointerDown={(event) => {
              event.stopPropagation();
              suppressClick.current = false;
              if (!onPausePointMove) {
                return;
              }
              event.currentTarget.setPointerCapture(event.pointerId);
              setMove({
                id: pausePoint.id,
                atMs,
                fromX: event.clientX,
                moved: false
              });
            }}
            onPointerMove={(event) => {
              if (move?.id !== pausePoint.id) {
                return;
              }
              if (!move.moved) {
                if (Math.abs(event.clientX - move.fromX) < 4) {
                  return;
                }
                pause();
              }
              const next = Math.round(fractionAt(event) * durationMs);
              setMove({ ...move, atMs: next, moved: true });
              seek(next);
            }}
            onPointerUp={() => {
              if (move?.id !== pausePoint.id) {
                return;
              }
              setMove(null);
              if (!move.moved) {
                return;
              }
              // The click that follows this pointerup ends the drag, so it
              // shouldn't also seek to the pause point.
              suppressClick.current = true;
              if (move.atMs !== pausePoint.atMs) {
                onPausePointMove?.(pausePoint.id, move.atMs);
              }
            }}
            onPointerCancel={() => setMove(null)}
            onClick={() => {
              if (!suppressClick.current) {
                onPausePointClick?.(pausePoint.id);
              }
            }}
            aria-label={`Pause point at ${formatMs(atMs)}`}
          />
        );
      })}

      {comments.map((comment) => (
        <button
          key={comment.id}
          type="button"
          className={styles.comment}
          data-resolved={comment.resolved || undefined}
          style={{ left: percent(comment.atMs) }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onCommentClick?.(comment.id)}
          aria-label={`Comment at ${formatMs(comment.atMs)}`}
        />
      ))}

      {hover !== null && durationMs > 0 && (
        <SpritePreview
          videoId={videoId}
          aspectRatio={aspectRatio}
          fraction={hover}
          label={formatMs(hover * durationMs)}
        />
      )}
    </div>
  );
}

function SpritePreview({
  videoId,
  aspectRatio,
  fraction,
  label
}: {
  videoId: string;
  aspectRatio: number;
  fraction: number;
  label: string;
}) {
  // The worker samples THUMB_COUNT frames evenly, so thumb i covers
  // [i, i + 1) / THUMB_COUNT of the duration.
  const index = Math.min(THUMB_COUNT - 1, Math.floor(fraction * THUMB_COUNT));
  const column = index % SPRITE.columns;
  const row = Math.floor(index / SPRITE.columns);

  return (
    <div
      className={styles.preview}
      style={{ left: `${fraction * 100}%` }}
      aria-hidden
    >
      <div
        className={styles.previewImage}
        style={{
          aspectRatio,
          backgroundImage: `url(${mediaUrl(videoId, 'sprite')})`,
          backgroundSize: `${SPRITE.columns * 100}% ${SPRITE.rows * 100}%`,
          backgroundPosition: `${(column / (SPRITE.columns - 1)) * 100}% ${(row / (SPRITE.rows - 1)) * 100}%`
        }}
      />
      <span>{label}</span>
    </div>
  );
}
