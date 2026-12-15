export type Annotation = {
  id: number;
  startMs: number;
  endMs: number | null;
  x: number;
  y: number;
  width: number;
  height: number;
  note: string;
  // Hex #rrggbb.
  color: string;
  // Set on optimistic entries that haven't been saved yet.
  pending?: boolean;
};

export type AnnotationDraft = Omit<Annotation, 'id' | 'note' | 'pending'>;

// startMs and endMs change together, as do x, y, width and height (see
// annotationPatch in validation.ts).
export type AnnotationPatch = Partial<
  Pick<
    Annotation,
    'note' | 'color' | 'startMs' | 'endMs' | 'x' | 'y' | 'width' | 'height'
  >
>;

// Matches the column default in prisma/schema.prisma and --annotation.
export const DEFAULT_ANNOTATION_COLOR = '#1e40af';

// Black or white, whichever reads better on `hex` (WCAG relative luminance).
export function textColorOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.179 ? '#000' : '#fff';
}

// How long an annotation with no end time stays on screen.
export const INSTANT_WINDOW_MS = 1000;

export function annotationEndMs(a: Pick<Annotation, 'startMs' | 'endMs'>) {
  return a.endMs ?? a.startMs + INSTANT_WINDOW_MS;
}

export function isVisibleAt(
  a: Pick<Annotation, 'startMs' | 'endMs'>,
  ms: number
) {
  return ms >= a.startMs && ms <= annotationEndMs(a);
}
