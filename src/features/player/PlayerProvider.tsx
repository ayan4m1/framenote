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
import { timeRescaleAt } from '@/features/time-rescales/types';
import { parseTime } from '@/lib/time';

type TimeRescaleRange = { startMs: number; endMs: number; factor: number };

// A–B loop; it plays only once both ends are set.
export type Loop = { aMs: number | null; bMs: number | null };

export const SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const;
// Used for videos processed before the frame rate was stored.
export const DEFAULT_FPS = 30;
// Browsers reject playback rates outside roughly this range.
const MIN_RATE = 0.0625;
const MAX_RATE = 16;
const VOLUME_KEY = 'framenote:volume';

type PlayerContextValue = {
  videoRef: RefObject<HTMLVideoElement | null>;
  // Element that goes fullscreen (the stage plus controls).
  fullscreenRef: RefObject<HTMLDivElement | null>;
  currentMs: number;
  durationMs: number;
  fps: number;
  paused: boolean;
  // The pause point playback last stopped at, until it resumes or seeks.
  haltedAtMs: number | null;
  speed: number;
  volume: number;
  muted: boolean;
  loop: Loop;
  fullscreen: boolean;
  play(): void;
  pause(): void;
  toggle(): void;
  seek(ms: number): void;
  seekBy(ms: number): void;
  // Pauses and moves `frames` frames forward (or back, if negative).
  stepFrames(frames: number): void;
  setSpeed(speed: number): void;
  setVolume(volume: number): void;
  toggleMute(): void;
  setLoopPoint(end: 'a' | 'b'): void;
  clearLoop(): void;
  toggleFullscreen(): void;
  // Spread onto the <video> element (see VideoPlayer).
  handlers: {
    onLoadedMetadata(): void;
    onPlay(): void;
    onPause(): void;
    onTimeUpdate(): void;
    onSeeked(): void;
    onVolumeChange(): void;
  };
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({
  initialDurationMs = 0,
  fps = DEFAULT_FPS,
  pausePointsMs = [],
  timeRescales = [],
  children
}: {
  initialDurationMs?: number;
  fps?: number;
  // Playback stops when it crosses one of these; playing again resumes.
  pausePointsMs?: number[];
  // Playback runs at `factor` x speed inside each range, 1x elsewhere.
  timeRescales?: TimeRescaleRange[];
  children: ReactNode;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fullscreenRef = useRef<HTMLDivElement>(null);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(initialDurationMs);
  const [paused, setPaused] = useState(true);
  const [haltedAtMs, setHaltedAtMs] = useState<number | null>(null);
  const [speed, setSpeedState] = useState(1);
  const [volume, setVolumeState] = useState(1);
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState<Loop>({ aMs: null, bMs: null });
  const [fullscreen, setFullscreen] = useState(false);

  // Read from the frame loop, so kept in refs rather than effect deps.
  const pausePointsRef = useRef(pausePointsMs);
  useEffect(() => {
    pausePointsRef.current = pausePointsMs;
  }, [pausePointsMs]);
  const timeRescalesRef = useRef(timeRescales);
  useEffect(() => {
    timeRescalesRef.current = timeRescales;
  }, [timeRescales]);
  const speedRef = useRef(speed);
  const loopRef = useRef(loop);
  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);
  // `?t=` is applied once, when the video first knows its duration.
  const deepLinkedRef = useRef(false);

  // Sets the playback rate for position `ms`; called every frame while
  // playing and on seek/play so a new position starts at the right speed.
  // Time rescales are relative to the viewer's chosen speed.
  const applyRate = useCallback((video: HTMLVideoElement, ms: number) => {
    const factor = timeRescaleAt(timeRescalesRef.current, ms)?.factor ?? 1;
    const rate = Math.min(
      MAX_RATE,
      Math.max(MIN_RATE, factor * speedRef.current)
    );
    if (video.playbackRate !== rate) {
      video.playbackRate = rate;
    }
  }, []);
  // Playback position at the previous frame; a pause point fires when it lies
  // in (lastMs, now]. Seeks and resumes reset it, so jumping over a point or
  // resuming from exactly on one doesn't stop again.
  const lastMsRef = useRef(0);

  const sync = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      setCurrentMs(Math.round(video.currentTime * 1000));
    }
  }, []);

  const seek = useCallback(
    (ms: number) => {
      const video = videoRef.current;
      if (!video) {
        return;
      }
      video.currentTime = Math.max(0, ms) / 1000;
      lastMsRef.current = Math.max(0, Math.round(ms));
      applyRate(video, lastMsRef.current);
      setCurrentMs(lastMsRef.current);
      setHaltedAtMs(null);
    },
    [applyRate]
  );

  // Restore the viewer's volume; onVolumeChange then syncs it into state.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(VOLUME_KEY) ?? 'null');
      if (typeof saved?.volume === 'number') {
        video.volume = Math.min(1, Math.max(0, saved.volume));
      }
      if (typeof saved?.muted === 'boolean') {
        video.muted = saved.muted;
      }
    } catch {
      // Storage unavailable or corrupt; keep the defaults.
    }
  }, []);

  useEffect(() => {
    const onChange = () =>
      setFullscreen(
        document.fullscreenElement !== null &&
          document.fullscreenElement === fullscreenRef.current
      );
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // timeupdate fires only ~4x/second; follow frames while playing so overlays
  // appear and disappear on time, and pause points stop playback on the frame.
  useEffect(() => {
    if (paused) {
      return;
    }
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
        // Jump back to A when playback crosses B (not when it starts past B).
        const { aMs, bMs } = loopRef.current;
        if (aMs !== null && bMs !== null && last < bMs && now >= bMs) {
          video.currentTime = aMs / 1000;
          lastMsRef.current = aMs;
          applyRate(video, aMs);
          setCurrentMs(aMs);
          frame = requestAnimationFrame(tick);
          return;
        }
        lastMsRef.current = now;
        applyRate(video, now);
      }
      sync();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [paused, sync, applyRate]);

  const value = useMemo<PlayerContextValue>(() => {
    const play = () => void videoRef.current?.play();
    const pause = () => videoRef.current?.pause();
    const positionMs = () => (videoRef.current?.currentTime ?? 0) * 1000;
    const clampMs = (ms: number) => Math.min(durationMs, Math.max(0, ms));
    return {
      videoRef,
      fullscreenRef,
      currentMs,
      durationMs,
      fps,
      paused,
      haltedAtMs,
      speed,
      volume,
      muted,
      loop,
      fullscreen,
      play,
      pause,
      toggle: () => (videoRef.current?.paused ? play() : pause()),
      seek,
      seekBy: (ms) => seek(clampMs(positionMs() + ms)),
      stepFrames: (frames) => {
        const video = videoRef.current;
        if (!video) {
          return;
        }
        video.pause();
        // Land mid-frame so rounding never shows the neighbouring frame.
        const index = Math.floor(video.currentTime * fps + 1e-3) + frames;
        seek(clampMs(((Math.max(0, index) + 0.5) / fps) * 1000));
      },
      setSpeed: (next) => {
        speedRef.current = next;
        setSpeedState(next);
        const video = videoRef.current;
        if (video) {
          applyRate(video, positionMs());
        }
      },
      setVolume: (next) => {
        const video = videoRef.current;
        if (!video) {
          return;
        }
        video.volume = next;
        if (next > 0) {
          video.muted = false;
        }
      },
      toggleMute: () => {
        const video = videoRef.current;
        if (video) {
          video.muted = !video.muted;
        }
      },
      setLoopPoint: (end) => {
        const ms = Math.round(positionMs());
        setLoop(({ aMs, bMs }) =>
          end === 'a'
            ? { aMs: ms, bMs: bMs !== null && bMs > ms ? bMs : null }
            : { aMs: aMs !== null && aMs < ms ? aMs : null, bMs: ms }
        );
      },
      clearLoop: () => setLoop({ aMs: null, bMs: null }),
      toggleFullscreen: () => {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        } else {
          void fullscreenRef.current?.requestFullscreen().catch(() => {});
        }
      },
      handlers: {
        onLoadedMetadata: () => {
          const video = videoRef.current;
          if (!video) {
            return;
          }
          const duration = Number.isFinite(video.duration)
            ? Math.round(video.duration * 1000)
            : durationMs;
          setDurationMs(duration);
          if (!deepLinkedRef.current) {
            deepLinkedRef.current = true;
            const t = new URLSearchParams(location.search).get('t');
            const ms = t === null ? null : parseTime(t);
            if (ms !== null) {
              seek(Math.min(ms, duration));
            }
          }
        },
        onPlay: () => {
          const video = videoRef.current;
          if (video) {
            lastMsRef.current = Math.round(video.currentTime * 1000);
            applyRate(video, lastMsRef.current);
          }
          setHaltedAtMs(null);
          setPaused(false);
        },
        onPause: () => {
          setPaused(true);
          sync();
        },
        onTimeUpdate: sync,
        onSeeked: sync,
        onVolumeChange: () => {
          const video = videoRef.current;
          if (!video) {
            return;
          }
          setVolumeState(video.volume);
          setMuted(video.muted);
          try {
            localStorage.setItem(
              VOLUME_KEY,
              JSON.stringify({ volume: video.volume, muted: video.muted })
            );
          } catch {
            // Not persisted; the setting still applies to this page.
          }
        }
      }
    };
  }, [
    currentMs,
    durationMs,
    paused,
    haltedAtMs,
    speed,
    volume,
    muted,
    loop,
    fullscreen,
    fps,
    seek,
    sync,
    applyRate
  ]);

  return <PlayerContext value={value}>{children}</PlayerContext>;
}

export function usePlayer() {
  const player = use(PlayerContext);
  if (!player) {
    throw new Error('usePlayer must be used within PlayerProvider');
  }
  return player;
}
