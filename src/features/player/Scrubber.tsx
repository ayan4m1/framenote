'use client';

import { useRef, useState, type PointerEvent } from 'react';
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

const THUMB_COUNT = SPRITE.columns * SPRITE.rows;

export function Scrubber({
  videoId,
  aspectRatio,
  markers = [],
  onMarkerClick,
  pausePoints = [],
  onPausePointClick,
  timeRescales = []
}: {
  videoId: string;
  aspectRatio: number;
  markers?: ScrubberMarker[];
  onMarkerClick?: (id: number) => void;
  pausePoints?: ScrubberPausePoint[];
  onPausePointClick?: (id: number) => void;
  timeRescales?: ScrubberRange[];
}) {
  const { currentMs, durationMs, seek, loop } = usePlayer();
  const track = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);

  const fractionAt = (event: PointerEvent) => {
    const rect = track.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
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
        if (dragging.current) seek(fraction * durationMs);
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

      {markers.map((marker) => (
        <button
          key={marker.id}
          type="button"
          className={styles.marker}
          data-selected={marker.selected || undefined}
          style={{
            left: percent(marker.startMs),
            background: marker.color,
            width: `max(4px, calc(${percent(marker.endMs)} - ${percent(marker.startMs)}))`
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onMarkerClick?.(marker.id)}
          aria-label={`Annotation at ${formatMs(marker.startMs)}`}
        />
      ))}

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

      {pausePoints.map((pausePoint) => (
        <button
          key={pausePoint.id}
          type="button"
          className={styles.pausePoint}
          style={{ left: percent(pausePoint.atMs) }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onPausePointClick?.(pausePoint.id)}
          aria-label={`Pause point at ${formatMs(pausePoint.atMs)}`}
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
