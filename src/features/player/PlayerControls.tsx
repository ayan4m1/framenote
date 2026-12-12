'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck,
  faCompress,
  faExpand,
  faKeyboard,
  faLink,
  faPause,
  faPlay,
  faRepeat,
  faVolumeHigh,
  faVolumeXmark,
  faXmark
} from '@fortawesome/free-solid-svg-icons';
import { useEffect, useState, type ReactNode } from 'react';
import { formatMs, formatMsPrecise } from '@/lib/time';
import { SPEEDS, usePlayer } from './PlayerProvider';
import {
  Scrubber,
  type ScrubberComment,
  type ScrubberMarker,
  type ScrubberPausePoint,
  type ScrubberRange
} from './Scrubber';
import styles from './player.module.css';

export type ShortcutHelp = { keys: string; action: string };

export function PlayerControls({
  videoId,
  aspectRatio,
  markers,
  onMarkerClick,
  onMarkerResize,
  pausePoints,
  onPausePointClick,
  onPausePointMove,
  timeRescales,
  comments,
  onCommentClick,
  shortcuts = [],
  helpOpen = false,
  onToggleHelp,
  toolbarExtra
}: {
  videoId: string;
  aspectRatio: number;
  markers?: ScrubberMarker[];
  onMarkerClick?: (id: number) => void;
  onMarkerResize?: (
    id: number,
    range: { startMs: number; endMs: number }
  ) => void;
  pausePoints?: ScrubberPausePoint[];
  onPausePointClick?: (id: number) => void;
  onPausePointMove?: (id: number, atMs: number) => void;
  timeRescales?: ScrubberRange[];
  comments?: ScrubberComment[];
  onCommentClick?: (id: number) => void;
  shortcuts?: ShortcutHelp[];
  helpOpen?: boolean;
  onToggleHelp?: () => void;
  // Rendered after the loop indicator (e.g. the owner's clip export).
  toolbarExtra?: ReactNode;
}) {
  const {
    paused,
    toggle,
    currentMs,
    durationMs,
    speed,
    setSpeed,
    volume,
    muted,
    setVolume,
    toggleMute,
    loop,
    clearLoop,
    fullscreen,
    toggleFullscreen
  } = usePlayer();
  const loopSet = loop.aMs !== null || loop.bMs !== null;

  return (
    <div className={styles.controlsWrap}>
      <div className={styles.controls}>
        <button
          type="button"
          onClick={toggle}
          aria-label={paused ? 'Play' : 'Pause'}
        >
          <FontAwesomeIcon icon={paused ? faPlay : faPause} />
        </button>
        <span className={styles.time}>
          {/* Milliseconds matter when stepping frames, not while playing. */}
          {paused ? formatMsPrecise(currentMs) : formatMs(currentMs)} /{' '}
          {formatMs(durationMs)}
        </span>
        <Scrubber
          videoId={videoId}
          aspectRatio={aspectRatio}
          markers={markers}
          onMarkerClick={onMarkerClick}
          onMarkerResize={onMarkerResize}
          pausePoints={pausePoints}
          onPausePointClick={onPausePointClick}
          onPausePointMove={onPausePointMove}
          timeRescales={timeRescales}
          comments={comments}
          onCommentClick={onCommentClick}
        />
      </div>

      <div className={styles.toolbar}>
        <label className={styles.speed}>
          <span className={styles.visuallyHidden}>Playback speed</span>
          <select
            value={speed}
            onChange={(event) => setSpeed(Number(event.target.value))}
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>

        <div className={styles.volume}>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            <FontAwesomeIcon
              icon={muted || volume === 0 ? faVolumeXmark : faVolumeHigh}
            />
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            aria-label="Volume"
          />
        </div>

        {loopSet && (
          <span className={styles.loop}>
            <FontAwesomeIcon icon={faRepeat} />{' '}
            {loop.aMs === null ? '…' : formatMsPrecise(loop.aMs)} –{' '}
            {loop.bMs === null ? '…' : formatMsPrecise(loop.bMs)}
            <button type="button" onClick={clearLoop} aria-label="Clear loop">
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </span>
        )}

        {toolbarExtra}

        <span className={styles.spacer} />

        <CopyTimeLink currentMs={currentMs} />

        {shortcuts.length > 0 && (
          <div className={styles.help}>
            <button
              type="button"
              onClick={onToggleHelp}
              aria-expanded={helpOpen}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <FontAwesomeIcon icon={faKeyboard} />
            </button>
            {helpOpen && (
              <dl className={styles.helpPanel}>
                {shortcuts.map((s) => (
                  <div key={s.keys}>
                    <dt>{s.keys}</dt>
                    <dd>{s.action}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          title={fullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
        >
          <FontAwesomeIcon icon={fullscreen ? faCompress : faExpand} />
        </button>
      </div>
    </div>
  );
}

// Copies this page's URL with ?t= set to the current position.
function CopyTimeLink({ currentMs }: { currentMs: number }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      onClick={async () => {
        const url = new URL(location.href);
        url.searchParams.set('t', (currentMs / 1000).toFixed(3));
        try {
          await navigator.clipboard.writeText(url.toString());
          setCopied(true);
        } catch {
          // Clipboard blocked (e.g. insecure context); nothing to show.
        }
      }}
      title="Copy link at this time"
    >
      <FontAwesomeIcon icon={copied ? faCheck : faLink} />{' '}
      {copied ? 'Copied' : formatMs(currentMs)}
    </button>
  );
}
