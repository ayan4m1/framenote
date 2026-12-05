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
  // The pause point playback last stopped at, until it resumes or seeks.
  haltedAtMs: number | null;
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
  pausePointsMs = [],
  children
}: {
  initialDurationMs?: number;
  // Playback stops when it crosses one of these; playing again resumes.
  pausePointsMs?: number[];
  children: ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(initialDurationMs);
  const [paused, setPaused] = useState(true);
  const [haltedAtMs, setHaltedAtMs] = useState<number | null>(null);

  // Read from the frame loop, so kept in refs rather than effect deps.
  const pausePointsRef = useRef(pausePointsMs);
  useEffect(() => {
    pausePointsRef.current = pausePointsMs;
  }, [pausePointsMs]);
  // Playback position at the previous frame; a pause point fires when it lies
  // in (lastMs, now]. Seeks and resumes reset it, so jumping over a point or
  // resuming from exactly on one doesn't stop again.
  const lastMsRef = useRef(0);

  const sync = useCallback(() => {
    const video = videoRef.current;
    if (video) setCurrentMs(Math.round(video.currentTime * 1000));
  }, []);

  // timeupdate fires only ~4x/second; follow frames while playing so overlays
  // appear and disappear on time, and pause points stop playback on the frame.
  useEffect(() => {
    if (paused) return;
    let frame = requestAnimationFrame(function tick() {
      const video = videoRef.current;
      if (video) {
        const last = lastMsRef.current;
        const now = Math.round(video.currentTime * 1000);
        const hit = pausePointsRef.current
          .filter((ms) => ms > last && ms <= now)
          .reduce((a, b) => Math.min(a, b), Infinity);
        if (hit !== Infinity) {
          video.pause();
          video.currentTime = hit / 1000;
          lastMsRef.current = hit;
          setCurrentMs(hit);
          setHaltedAtMs(hit);
          return;
        }
        lastMsRef.current = now;
      }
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
      haltedAtMs,
      play,
      pause,
      toggle: () => (videoRef.current?.paused ? play() : pause()),
      seek: (ms) => {
        const video = videoRef.current;
        if (!video) return;
        video.currentTime = Math.max(0, ms) / 1000;
        lastMsRef.current = Math.max(0, Math.round(ms));
        setCurrentMs(lastMsRef.current);
        setHaltedAtMs(null);
      },
      handlers: {
        onLoadedMetadata: () => {
          const video = videoRef.current;
          if (video && Number.isFinite(video.duration)) {
            setDurationMs(Math.round(video.duration * 1000));
          }
        },
        onPlay: () => {
          const video = videoRef.current;
          if (video) lastMsRef.current = Math.round(video.currentTime * 1000);
          setHaltedAtMs(null);
          setPaused(false);
        },
        onPause: () => {
          setPaused(true);
          sync();
        },
        onTimeUpdate: sync,
        onSeeked: sync
      }
    };
  }, [currentMs, durationMs, paused, haltedAtMs, sync]);

  return <PlayerContext value={value}>{children}</PlayerContext>;
}

export function usePlayer() {
  const player = use(PlayerContext);
  if (!player) throw new Error('usePlayer must be used within PlayerProvider');
  return player;
}
