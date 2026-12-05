export type Annotation = {
  id: number;
  startMs: number;
  endMs: number | null;
  x: number;
  y: number;
  width: number;
  height: number;
  note: string;
  // Set on optimistic entries that haven't been saved yet.
  pending?: boolean;
};

export type AnnotationDraft = Omit<Annotation, 'id' | 'note' | 'pending'>;

// How long an annotation with no end time stays on screen.
export const INSTANT_WINDOW_MS = 1000;

export function annotationEndMs(a: Pick<Annotation, 'startMs' | 'endMs'>) {
  return a.endMs ?? a.startMs + INSTANT_WINDOW_MS;
}

export function isVisibleAt(a: Annotation, ms: number) {
  return ms >= a.startMs && ms <= annotationEndMs(a);
}
