'use client';

import { useEffect, useRef } from 'react';

// Keyed by KeyboardEvent.key. Return false to let the event through
// (e.g. Escape with nothing to cancel).
export type ShortcutMap = Record<
  string,
  (event: KeyboardEvent) => void | false
>;

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.isContentEditable ||
    target.closest('input, textarea, select, [contenteditable]') !== null
  );
}

// One window-level listener for the player's keyboard shortcuts. Ignored while
// typing in a field or with Ctrl/Meta/Alt held, so browser and OS shortcuts
// still work.
export function useShortcuts(shortcuts: ShortcutMap) {
  const ref = useRef(shortcuts);
  useEffect(() => {
    ref.current = shortcuts;
  }, [shortcuts]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey) {
        return;
      }
      if (event.altKey || isTyping(event.target)) {
        return;
      }
      const handler = ref.current[event.key];
      if (!handler) {
        return;
      }
      if (handler(event) === false) {
        return;
      }
      // Stops Space from also clicking a focused button or scrolling.
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
