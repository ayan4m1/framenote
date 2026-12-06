'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPause, faPlay } from '@fortawesome/free-solid-svg-icons';
import { formatMs } from '@/lib/time';
import { usePlayer } from './PlayerProvider';
import {
  Scrubber,
  type ScrubberMarker,
  type ScrubberPausePoint,
  type ScrubberRange
} from './Scrubber';
import styles from './player.module.css';

export function PlayerControls({
  videoId,
  aspectRatio,
  markers,
  onMarkerClick,
  pausePoints,
  onPausePointClick,
  timeRescales
}: {
  videoId: string;
  aspectRatio: number;
  markers?: ScrubberMarker[];
  onMarkerClick?: (id: number) => void;
  pausePoints?: ScrubberPausePoint[];
  onPausePointClick?: (id: number) => void;
  timeRescales?: ScrubberRange[];
}) {
  const { paused, toggle, currentMs, durationMs } = usePlayer();

  return (
    <div className={styles.controls}>
      <button
        type="button"
        onClick={toggle}
        aria-label={paused ? 'Play' : 'Pause'}
      >
        <FontAwesomeIcon icon={paused ? faPlay : faPause} />
      </button>
      <span className={styles.time}>
        {formatMs(currentMs)} / {formatMs(durationMs)}
      </span>
      <Scrubber
        videoId={videoId}
        aspectRatio={aspectRatio}
        markers={markers}
        onMarkerClick={onMarkerClick}
        pausePoints={pausePoints}
        onPausePointClick={onPausePointClick}
        timeRescales={timeRescales}
      />
    </div>
  );
}
