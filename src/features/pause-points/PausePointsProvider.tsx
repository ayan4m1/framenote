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
import type { PausePoint } from './types';

// Server actions bound to one video, passed down from the page. Omit them for
// a read-only viewer (share links).
export type PausePointActions = {
  create(atMs: number): Promise<ActionResult>;
  move(id: number, atMs: number): Promise<ActionResult>;
  remove(id: number): Promise<ActionResult>;
};

type Change =
  | { type: 'add'; pausePoint: PausePoint }
  | { type: 'move'; id: number; atMs: number }
  | { type: 'remove'; id: number };

function applyChange(pausePoints: PausePoint[], change: Change) {
  switch (change.type) {
    case 'add':
      if (pausePoints.some((p) => p.atMs === change.pausePoint.atMs)) {
        return pausePoints;
      }
      return [...pausePoints, change.pausePoint].sort(
        (a, b) => a.atMs - b.atMs
      );
    case 'move':
      // Moving onto another pause point merges the two (see movePausePoint).
      if (
        pausePoints.some((p) => p.id !== change.id && p.atMs === change.atMs)
      ) {
        return pausePoints.filter((p) => p.id !== change.id);
      }
      return pausePoints
        .map((p) =>
          p.id === change.id ? { ...p, atMs: change.atMs, pending: true } : p
        )
        .sort((a, b) => a.atMs - b.atMs);
    case 'remove':
      return pausePoints.filter((p) => p.id !== change.id);
  }
}

type PausePointsContextValue = {
  pausePoints: PausePoint[];
  readOnly: boolean;
  error: string | null;
  add(atMs: number): void;
  move(id: number, atMs: number): void;
  remove(id: number): void;
};

const PausePointsContext = createContext<PausePointsContextValue | null>(null);

export function PausePointsProvider({
  pausePoints: saved,
  actions,
  children
}: {
  pausePoints: PausePoint[];
  actions?: PausePointActions;
  children: ReactNode;
}) {
  // Server actions call refresh(), so `saved` updates once each write lands
  // and the optimistic copy falls back to it.
  const [pausePoints, change] = useOptimistic(saved, applyChange);
  const [, startTransition] = useTransition();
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

  const value: PausePointsContextValue = {
    pausePoints,
    readOnly: !actions,
    error,
    add: (atMs) => {
      if (!actions) {
        return;
      }
      run(
        { type: 'add', pausePoint: { id: -Date.now(), atMs, pending: true } },
        () => actions.create(atMs)
      );
    },
    move: (id, atMs) => {
      if (!actions) {
        return;
      }
      run({ type: 'move', id, atMs }, () => actions.move(id, atMs));
    },
    remove: (id) => {
      if (!actions) {
        return;
      }
      run({ type: 'remove', id }, () => actions.remove(id));
    }
  };

  return <PausePointsContext value={value}>{children}</PausePointsContext>;
}

export function usePausePoints() {
  const value = use(PausePointsContext);
  if (!value) {
    throw new Error('usePausePoints must be used within PausePointsProvider');
  }
  return value;
}
