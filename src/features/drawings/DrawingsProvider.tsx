'use client';

import {
  createContext,
  use,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
  type RefObject
} from 'react';
import { DEFAULT_DURATION_MS } from '@/features/annotations/AnnotationOverlay';
import { useAnnotations } from '@/features/annotations/AnnotationsProvider';
import { DEFAULT_ANNOTATION_COLOR } from '@/features/annotations/types';
import { usePlayer } from '@/features/player/PlayerProvider';
import type { ActionResult } from '@/lib/action-result';
import type { Drawing } from './types';

// Server actions bound to one video, passed down from the page. Omit them for
// a read-only viewer (share links). Both writes take the FormData that save()
// builds: start, end, color and the PNG as `image`.
export type DrawingActions = {
  create(formData: FormData): Promise<ActionResult>;
  update(id: number, formData: FormData): Promise<ActionResult>;
  remove(id: number): Promise<ActionResult>;
};

type Timing = Pick<Drawing, 'startMs' | 'endMs'>;

// The drawing open on the canvas; `id` is null for a new one. `url` is what
// the canvas starts from, and `hasInk` whether anything is on it. `syncedMs`
// is the player time when the timing was last set (see followPlayer).
export type DrawingEdit = Timing & {
  id: number | null;
  color: string;
  url: string | null;
  hasInk: boolean;
  syncedMs: number;
};

// A new drawing starts wherever the player is, keeping its duration. A typed
// start holds until the player moves again, like the pause point field.
function followPlayer(edit: DrawingEdit | null, currentMs: number) {
  if (!edit || edit.id !== null || edit.syncedMs === currentMs) {
    return edit;
  }
  return {
    ...edit,
    startMs: currentMs,
    endMs: edit.endMs === null ? null : currentMs + edit.endMs - edit.startMs,
    syncedMs: currentMs
  };
}

type Change =
  | { type: 'add'; drawing: Drawing }
  | { type: 'update'; id: number; patch: Partial<Drawing> }
  | { type: 'remove'; id: number };

function applyChange(drawings: Drawing[], change: Change) {
  switch (change.type) {
    case 'add':
      return [...drawings, change.drawing].sort(
        (a, b) => a.startMs - b.startMs
      );
    case 'update':
      return drawings
        .map((d) =>
          d.id === change.id ? { ...d, ...change.patch, pending: true } : d
        )
        .sort((a, b) => a.startMs - b.startMs);
    case 'remove':
      return drawings.filter((d) => d.id !== change.id);
  }
}

// Brush width in on-screen pixels (see DrawingCanvas).
export const STROKE_WIDTH = { min: 1, max: 40, initial: 4 } as const;

type DrawingsContextValue = {
  drawings: Drawing[];
  readOnly: boolean;
  editing: DrawingEdit | null;
  /** Merges into the open drawing; ignored when none is open. */
  edit(patch: Partial<DrawingEdit>): void;
  strokeWidth: number;
  setStrokeWidth(width: number): void;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  error: string | null;
  /** Opens `drawing` on the canvas, or a blank one at the current time. */
  start(drawing?: Drawing): void;
  clear(): void;
  cancel(): void;
  save(timing: Timing): Promise<void>;
  remove(id: number): void;
};

const DrawingsContext = createContext<DrawingsContextValue | null>(null);

export function DrawingsProvider({
  drawings: saved,
  actions,
  children
}: {
  drawings: Drawing[];
  actions?: DrawingActions;
  children: ReactNode;
}) {
  const { currentMs, pause, seek } = usePlayer();
  const annotations = useAnnotations();
  // Server actions call refresh(), so `saved` updates once each write lands
  // and the optimistic copy falls back to it.
  const [drawings, change] = useOptimistic(saved, applyChange);
  const [, startTransition] = useTransition();
  const [editState, setEditing] = useState<DrawingEdit | null>(null);
  const editing = followPlayer(editState, currentMs);
  const [strokeWidth, setStrokeWidth] = useState<number>(STROKE_WIDTH.initial);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const run = (
    optimistic: Change,
    write: () => Promise<ActionResult>,
    // Object URL shown until the saved file replaces it.
    blobUrl?: string
  ) => {
    setError(null);
    startTransition(async () => {
      change(optimistic);
      try {
        const result = await write();
        if (!result.ok) {
          setError(result.error);
        }
      } finally {
        if (blobUrl) {
          URL.revokeObjectURL(blobUrl);
        }
      }
    });
  };

  const value: DrawingsContextValue = {
    drawings,
    readOnly: !actions,
    editing,
    // Merges into what's shown, so a followed start is kept.
    edit: (patch) =>
      setEditing(editing && { ...editing, ...patch, syncedMs: currentMs }),
    strokeWidth,
    setStrokeWidth,
    canvasRef,
    error,
    start: (drawing) => {
      if (!actions) {
        return;
      }
      // One thing at a time: drop any text annotation being placed.
      annotations.setPlacing(false);
      annotations.setDraft(null);
      annotations.select(null);
      pause();
      setError(null);
      if (drawing) {
        seek(drawing.startMs);
        setEditing({
          id: drawing.id,
          startMs: drawing.startMs,
          endMs: drawing.endMs,
          color: drawing.color,
          url: drawing.url,
          hasInk: true,
          syncedMs: drawing.startMs
        });
        return;
      }
      setEditing({
        id: null,
        startMs: currentMs,
        endMs: currentMs + DEFAULT_DURATION_MS,
        color: DEFAULT_ANNOTATION_COLOR,
        url: null,
        hasInk: false,
        syncedMs: currentMs
      });
    },
    clear: () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
      setEditing((current) => current && { ...current, hasInk: false });
    },
    cancel: () => setEditing(null),
    save: async (timing) => {
      const canvas = canvasRef.current;
      if (!actions || !editing || !editing.hasInk || !canvas) {
        return;
      }
      // Exported before the transition: optimistic updates must happen in
      // it synchronously, not after an await.
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png')
      );
      if (!blob) {
        setError('Couldn’t export the drawing.');
        return;
      }
      const { id, color } = editing;
      const formData = new FormData();
      formData.set('start', String(timing.startMs));
      formData.set('end', timing.endMs === null ? '' : String(timing.endMs));
      formData.set('color', color);
      formData.set('image', blob, 'drawing.png');
      const url = URL.createObjectURL(blob);
      const fields = { ...timing, color, url };
      setEditing(null);
      if (id === null) {
        run(
          {
            type: 'add',
            drawing: { ...fields, id: -Date.now(), pending: true }
          },
          () => actions.create(formData),
          url
        );
        return;
      }
      run(
        { type: 'update', id, patch: fields },
        () => actions.update(id, formData),
        url
      );
    },
    remove: (id) => {
      if (!actions) {
        return;
      }
      if (editing?.id === id) {
        setEditing(null);
      }
      run({ type: 'remove', id }, () => actions.remove(id));
    }
  };

  return <DrawingsContext value={value}>{children}</DrawingsContext>;
}

export function useDrawings() {
  const value = use(DrawingsContext);
  if (!value) {
    throw new Error('useDrawings must be used within DrawingsProvider');
  }
  return value;
}
