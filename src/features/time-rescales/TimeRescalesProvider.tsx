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
import type { TimeRescale } from './types';

export type TimeRescaleInput = Pick<
  TimeRescale,
  'startMs' | 'endMs' | 'factor'
>;

// Server actions bound to one video, passed down from the page. Omit them for
// a read-only viewer (share links).
export type TimeRescaleActions = {
  create(input: TimeRescaleInput): Promise<ActionResult>;
  remove(id: number): Promise<ActionResult>;
};

type Change =
  { type: 'add'; timeRescale: TimeRescale } | { type: 'remove'; id: number };

function applyChange(timeRescales: TimeRescale[], change: Change) {
  switch (change.type) {
    case 'add': {
      const { startMs, endMs } = change.timeRescale;
      // The server rejects overlaps, so don't show one optimistically.
      if (timeRescales.some((r) => r.startMs < endMs && r.endMs > startMs)) {
        return timeRescales;
      }
      return [...timeRescales, change.timeRescale].sort(
        (a, b) => a.startMs - b.startMs
      );
    }
    case 'remove':
      return timeRescales.filter((r) => r.id !== change.id);
  }
}

type TimeRescalesContextValue = {
  timeRescales: TimeRescale[];
  readOnly: boolean;
  error: string | null;
  clearError(): void;
  add(input: TimeRescaleInput): void;
  remove(id: number): void;
};

const TimeRescalesContext = createContext<TimeRescalesContextValue | null>(
  null
);

export function TimeRescalesProvider({
  timeRescales: saved,
  actions,
  children
}: {
  timeRescales: TimeRescale[];
  actions?: TimeRescaleActions;
  children: ReactNode;
}) {
  // Server actions call refresh(), so `saved` updates once each write lands
  // and the optimistic copy falls back to it.
  const [timeRescales, change] = useOptimistic(saved, applyChange);
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (optimistic: Change, write: () => Promise<ActionResult>) => {
    setError(null);
    startTransition(async () => {
      change(optimistic);
      const result = await write();
      if (!result.ok) setError(result.error);
    });
  };

  const value: TimeRescalesContextValue = {
    timeRescales,
    readOnly: !actions,
    error,
    clearError: () => setError(null),
    add: (input) => {
      if (!actions) return;
      run(
        {
          type: 'add',
          timeRescale: { id: -Date.now(), ...input, pending: true }
        },
        () => actions.create(input)
      );
    },
    remove: (id) => {
      if (!actions) return;
      run({ type: 'remove', id }, () => actions.remove(id));
    }
  };

  return <TimeRescalesContext value={value}>{children}</TimeRescalesContext>;
}

export function useTimeRescales() {
  const value = use(TimeRescalesContext);
  if (!value) {
    throw new Error('useTimeRescales must be used within TimeRescalesProvider');
  }
  return value;
}
