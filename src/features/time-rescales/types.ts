export type TimeRescale = {
  id: number;
  startMs: number;
  endMs: number;
  // Playback speed within [startMs, endMs), e.g. 0.5 for half speed.
  factor: number;
  // Set on optimistic entries that haven't been saved yet.
  pending?: boolean;
};

// The range playing at `ms`, if any. Ranges don't overlap.
export function timeRescaleAt<T extends Omit<TimeRescale, 'id'>>(
  timeRescales: T[],
  ms: number
) {
  return timeRescales.find((r) => r.startMs <= ms && ms < r.endMs);
}

export function formatFactor(factor: number) {
  return `${factor.toFixed(2)}×`;
}
