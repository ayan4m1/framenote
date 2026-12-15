'use client';

import { useEffect, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { isVisibleAt } from '@/features/annotations/types';
import { usePlayer } from '@/features/player/PlayerProvider';
import { MAX_DRAWING_SIDE } from './constants';
import { useDrawings } from './DrawingsProvider';
import styles from './drawings.module.css';

// Saved drawings visible at the current time, stretched over the frame. Goes
// under the annotation overlay so boxes stay clickable.
export function DrawingImages() {
  const { currentMs } = usePlayer();
  const { drawings, editing } = useDrawings();
  const visible = drawings.filter(
    (d) => d.id !== editing?.id && isVisibleAt(d, currentMs)
  );

  return (
    <div className={styles.layer}>
      {visible.map((drawing) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={drawing.id}
          className={styles.image}
          src={drawing.url}
          alt=""
          draggable={false}
          data-pending={drawing.pending || undefined}
        />
      ))}
    </div>
  );
}

// Every inked pixel becomes `color`, keeping the bitmap single-color.
function recolor(canvas: HTMLCanvasElement, color: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
}

type VideoSize = { videoWidth: number | null; videoHeight: number | null };

// The brush, over the whole stage while a drawing is open. Keyed by drawing so
// each one starts from a fresh canvas.
export function DrawingCanvas(props: VideoSize) {
  const { editing } = useDrawings();
  return editing ? <Brush key={editing.id ?? 'new'} {...props} /> : null;
}

// The bitmap has the video's own resolution (at most MAX_DRAWING_SIDE per
// side), so it lines up with the frame at any player size and in exported
// clips.
function Brush({ videoWidth, videoHeight }: VideoSize) {
  const { editing, edit, strokeWidth, canvasRef } = useDrawings();
  const last = useRef<{ x: number; y: number } | null>(null);
  const color = editing?.color;
  const url = editing?.url ?? null;
  const colorRef = useRef(color);

  // Sized once per open drawing.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const width = videoWidth ?? Math.round(rect.width * devicePixelRatio);
    const height = videoHeight ?? Math.round(rect.height * devicePixelRatio);
    const scale = Math.min(1, MAX_DRAWING_SIDE / Math.max(width, height, 1));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    if (!url) {
      return;
    }

    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (cancelled) {
        return;
      }
      canvas
        .getContext('2d')
        ?.drawImage(image, 0, 0, canvas.width, canvas.height);
      // The color may have changed while it loaded.
      if (colorRef.current) {
        recolor(canvas, colorRef.current);
      }
    };
    image.src = url;
    return () => {
      cancelled = true;
    };
  }, [canvasRef, videoWidth, videoHeight, url]);

  useEffect(() => {
    colorRef.current = color;
    if (color && canvasRef.current) {
      recolor(canvasRef.current, color);
    }
  }, [canvasRef, color]);

  if (!editing) {
    return null;
  }

  const pointAt = (event: { clientX: number; clientY: number }) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * canvas.width) / rect.width,
      y: ((event.clientY - rect.top) * canvas.height) / rect.height
    };
  };

  // Stroke width is in on-screen pixels, whatever the bitmap's resolution.
  const brush = () => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    ctx.strokeStyle = editing.color;
    ctx.fillStyle = editing.color;
    ctx.lineWidth =
      (strokeWidth * canvas.width) / canvas.getBoundingClientRect().width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    return ctx;
  };

  return (
    <canvas
      ref={canvasRef}
      className={styles.canvas}
      aria-label="Drawing canvas"
      onPointerDown={(event: PointerEvent<HTMLCanvasElement>) => {
        if (event.button !== 0) {
          return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
        const point = pointAt(event);
        const ctx = brush();
        // A click leaves a dot.
        ctx.beginPath();
        ctx.arc(point.x, point.y, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        last.current = point;
        if (!editing.hasInk) {
          edit({ hasInk: true });
        }
      }}
      onPointerMove={(event) => {
        if (!last.current) {
          return;
        }
        const ctx = brush();
        // Coalesced events carry the points between frames, for smooth lines.
        const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
        for (const e of events.length ? events : [event.nativeEvent]) {
          const point = pointAt(e);
          ctx.beginPath();
          ctx.moveTo(last.current.x, last.current.y);
          ctx.lineTo(point.x, point.y);
          ctx.stroke();
          last.current = point;
        }
      }}
      onPointerUp={() => {
        last.current = null;
      }}
      onPointerCancel={() => {
        last.current = null;
      }}
    />
  );
}
