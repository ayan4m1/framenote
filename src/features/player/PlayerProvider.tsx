'use client';

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject
} from 'react';

type PlayerContextValue = {
  videoRef: RefObject<HTMLVideoElement | null>;
  currentMs: number;
  durationMs: number;
  paused: boolean;
  play(): void;
  pause(): void;
  toggle(): void;
  seek(ms: number): void;
  // Spread onto the <video> element (see VideoPlayer).
  handlers: {
    onLoadedMetadata(): void;
    onPlay(): void;
    onPause(): void;
    onTimeUpdate(): void;
    onSeeked(): void;
  };
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({
  initialDurationMs = 0,
  children
}: {
  initialDurationMs?: number;
  children: ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(initialDurationMs);
  const [paused, setPaused] = useState(true);

  const sync = useCallback(() => {
    const video = videoRef.current;
    if (video) setCurrentMs(Math.round(video.currentTime * 1000));
  }, []);

  // timeupdate fires only ~4x/second; follow frames while playing so overlays
  // appear and disappear on time.
  useEffect(() => {
    if (paused) return;
    let frame = requestAnimationFrame(function tick() {
      sync();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [paused, sync]);

  const value = useMemo<PlayerContextValue>(() => {
    const play = () => void videoRef.current?.play();
    const pause = () => videoRef.current?.pause();
    return {
      videoRef,
      currentMs,
      durationMs,
      paused,
      play,
      pause,
      toggle: () => (videoRef.current?.paused ? play() : pause()),
      seek: (ms) => {
        const video = videoRef.current;
        if (!video) return;
        video.currentTime = Math.max(0, ms) / 1000;
        setCurrentMs(Math.max(0, Math.round(ms)));
      },
      handlers: {
        onLoadedMetadata: () => {
          const video = videoRef.current;
          if (video && Number.isFinite(video.duration)) {
            setDurationMs(Math.round(video.duration * 1000));
          }
        },
        onPlay: () => setPaused(false),
        onPause: () => {
          setPaused(true);
          sync();
        },
        onTimeUpdate: sync,
        onSeeked: sync
      }
    };
  }, [currentMs, durationMs, paused, sync]);

  return <PlayerContext value={value}>{children}</PlayerContext>;
}

export function usePlayer() {
  const player = use(PlayerContext);
  if (!player) throw new Error('usePlayer must be used within PlayerProvider');
  return player;
}
