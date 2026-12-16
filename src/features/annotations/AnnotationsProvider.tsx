'use client';

import {
  createContext,
  use,
  useOptimistic,
  useState,
  useTransition,
  type ReactNode
} from 'react';
import type { ActionResult } from '@/lib/action-result';
import type { AnnotationInput } from '@/lib/validation';
import type { Annotation, AnnotationDraft, AnnotationPatch } from './types';

// Server actions bound to one video, passed down from the page. Omit them for
// a read-only viewer (share links).
export type AnnotationActions = {
  create(input: AnnotationInput): Promise<ActionResult>;
  update(id: number, patch: AnnotationPatch): Promise<ActionResult>;
  remove(id: number): Promise<ActionResult>;
};

type Change =
  | { type: 'add'; annotation: Annotation }
  | { type: 'update'; id: number; patch: AnnotationPatch }
  | { type: 'remove'; id: number };

function applyChange(annotations: Annotation[], change: Change) {
  switch (change.type) {
    case 'add':
      return [...annotations, change.annotation].sort(
        (a, b) => a.startMs - b.startMs
      );
    case 'update':
      return annotations
        .map((a) =>
          a.id === change.id ? { ...a, ...change.patch, pending: true } : a
        )
        .sort((a, b) => a.startMs - b.startMs);
    case 'remove':
      return annotations.filter((a) => a.id !== change.id);
  }
}

type AnnotationsContextValue = {
  annotations: Annotation[];
  readOnly: boolean;
  selectedId: number | null;
  select(id: number | null): void;
  /** Whether dragging on the video draws a new annotation box. */
  placing: boolean;
  setPlacing(placing: boolean): void;
  draft: AnnotationDraft | null;
  setDraft(draft: AnnotationDraft | null): void;
  /** Color to draw an annotation with, including any unsaved preview. */
  colorOf(annotation: Annotation): string;
  previewColor(preview: { id: number; color: string } | null): void;
  error: string | null;
  saveDraft(fields: Pick<Annotation, 'note' | 'startMs' | 'endMs'>): void;
  update(id: number, patch: AnnotationPatch): void;
  remove(id: number): void;
};

const AnnotationsContext = createContext<AnnotationsContextValue | null>(null);

export function AnnotationsProvider({
  annotations: saved,
  actions,
  children
}: {
  annotations: Annotation[];
  actions?: AnnotationActions;
  children: ReactNode;
}) {
  // Server actions call refresh(), so `saved` updates once each write lands
  // and the optimistic copy falls back to it.
  const [annotations, change] = useOptimistic(saved, applyChange);
  const [, startTransition] = useTransition();
  const [selectedId, select] = useState<number | null>(null);
  const [placing, setPlacing] = useState(false);
  const [draft, setDraft] = useState<AnnotationDraft | null>(null);
  const [colorPreview, previewColor] = useState<{
    id: number;
    color: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = (optimistic: Change, write: () => Promise<ActionResult>) => {
    setError(null);
    startTransition(async () => {
      change(optimistic);
      const result = await write();
      if (!result.ok) {
        setError(result.error);
      }
    });
  };

  const value: AnnotationsContextValue = {
    annotations,
    readOnly: !actions,
    selectedId,
    select,
    placing,
    setPlacing,
    draft,
    setDraft,
    colorOf: (annotation) =>
      colorPreview?.id === annotation.id
        ? colorPreview.color
        : annotation.color,
    previewColor,
    error,
    saveDraft: (fields) => {
      if (!actions || !draft) {
        return;
      }
      const input = { ...draft, ...fields };
      setDraft(null);
      run(
        {
          type: 'add',
          annotation: { ...input, id: -Date.now(), pending: true }
        },
        () => actions.create(input)
      );
    },
    update: (id, patch) => {
      if (!actions) {
        return;
      }
      run({ type: 'update', id, patch }, () => actions.update(id, patch));
    },
    remove: (id) => {
      if (!actions) {
        return;
      }
      if (selectedId === id) {
        select(null);
      }
      run({ type: 'remove', id }, () => actions.remove(id));
    }
  };

  return <AnnotationsContext value={value}>{children}</AnnotationsContext>;
}

export function useAnnotations() {
  const value = use(AnnotationsContext);
  if (!value) {
    throw new Error('useAnnotations must be used within AnnotationsProvider');
  }
  return value;
}
