'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGauge, faTrash, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useState } from 'react';
import { Accordion } from '@/components/Accordion';
import { usePlayer } from '@/features/player/PlayerProvider';
import { formatMsPrecise, formatTimecode, parseTime } from '@/lib/time';
import { TIME_RESCALE_MAX, TIME_RESCALE_MIN } from '@/lib/validation';
import { useTimeRescales } from './TimeRescalesProvider';
import { formatFactor } from './types';
import annotationStyles from '@/features/annotations/annotations.module.css';
import styles from './time-rescales.module.css';

export function TimeRescalePanel() {
  const { seek, pause } = usePlayer();
  const { timeRescales, readOnly, error, clearError, remove } =
    useTimeRescales();

  if (readOnly && timeRescales.length === 0) return null;

  const heading = (
    <>
      Time scaling{' '}
      <span className={annotationStyles.count}>{timeRescales.length}</span>
    </>
  );

  return (
    <section className={annotationStyles.list}>
      {readOnly ? (
        <h2 className={annotationStyles.listTitle}>{heading}</h2>
      ) : (
        <Accordion
          heading={heading}
          headingClassName={annotationStyles.listTitle}
        >
          <AddTimeRescaleForm />
        </Accordion>
      )}
      {error && (
        <p role="alert" className={annotationStyles.error}>
          {error}{' '}
          <button type="button" onClick={clearError}>
            <FontAwesomeIcon icon={faXmark} /> Dismiss
          </button>
        </p>
      )}
      {timeRescales.length === 0 ? (
        <p className={annotationStyles.hint}>
          Playback speeds up or slows down within each range.
        </p>
      ) : (
        <ol>
          {timeRescales.map((timeRescale) => (
            <li
              key={timeRescale.id}
              className={`${annotationStyles.item} ${styles.item}`}
              data-pending={timeRescale.pending || undefined}
            >
              <button
                type="button"
                className={annotationStyles.itemBody}
                onClick={() => {
                  pause();
                  seek(timeRescale.startMs);
                }}
              >
                <span className={styles.time}>
                  {formatMsPrecise(timeRescale.startMs)} –{' '}
                  {formatMsPrecise(timeRescale.endMs)}
                </span>
                <span className={styles.factor}>
                  {formatFactor(timeRescale.factor)}
                </span>
              </button>
              {!readOnly && !timeRescale.pending && (
                <button
                  type="button"
                  className="danger"
                  aria-label="Delete"
                  title="Delete"
                  onClick={() => remove(timeRescale.id)}
                >
                  <FontAwesomeIcon icon={faTrash} />
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// The slider moves in powers of two so 1x sits in the middle, with 0.25x and
// 4x equally far either side.
const SLIDER_MIN = Math.log2(TIME_RESCALE_MIN);
const SLIDER_MAX = Math.log2(TIME_RESCALE_MAX);
const TICKS = [0.25, 0.5, 1, 2, 4];

function sliderFactor(value: number) {
  const factor = Math.round(2 ** value * 100) / 100;
  return Math.min(TIME_RESCALE_MAX, Math.max(TIME_RESCALE_MIN, factor));
}

// Start follows the player; typing overrides it until the player time next
// changes (playback or a seek). End is start + duration.
function AddTimeRescaleForm() {
  const { currentMs } = usePlayer();
  const { add } = useTimeRescales();
  const [startEdit, setStartEdit] = useState<{
    text: string;
    atMs: number;
  } | null>(null);
  const [durationText, setDurationText] = useState(formatTimecode(1000));
  const [slider, setSlider] = useState(0);
  const [invalid, setInvalid] = useState<string | null>(null);

  const startText =
    startEdit && startEdit.atMs === currentMs
      ? startEdit.text
      : formatTimecode(currentMs);
  const startMs = parseTime(startText);
  const durationMs = parseTime(durationText);
  const factor = sliderFactor(slider);

  return (
    <form
      className={`${annotationStyles.form} ${styles.form}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (startMs === null || durationMs === null) {
          setInvalid('Use times like 00:01:23.500 or 83.5.');
          return;
        }
        if (durationMs === 0) {
          setInvalid('Duration must be longer than zero.');
          return;
        }
        setStartEdit(null);
        add({ startMs, endMs: startMs + durationMs, factor });
      }}
    >
      <div className={annotationStyles.timing}>
        <label className={annotationStyles.timeField}>
          <span>Start</span>
          <input
            value={startText}
            onChange={(event) => {
              setInvalid(null);
              setStartEdit({ text: event.target.value, atMs: currentMs });
            }}
            aria-invalid={startMs === null || undefined}
            title="hh:mm:ss.fff"
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        <label className={annotationStyles.timeField}>
          <span>Duration</span>
          <input
            value={durationText}
            onChange={(event) => {
              setInvalid(null);
              setDurationText(event.target.value);
            }}
            aria-invalid={durationMs === null || undefined}
            title="hh:mm:ss.fff"
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        <span className={annotationStyles.hint}>
          {startMs !== null && durationMs !== null
            ? `Ends at ${formatTimecode(startMs + durationMs)}`
            : ' '}
        </span>
        <label className={annotationStyles.timeField}>
          <span>Speed</span>
          <span className={styles.speed}>
            <input
              type="range"
              min={SLIDER_MIN}
              max={SLIDER_MAX}
              step={0.05}
              value={slider}
              list="time-rescale-ticks"
              onChange={(event) => setSlider(Number(event.target.value))}
              aria-valuetext={formatFactor(factor)}
            />
            <output className={styles.factor}>{formatFactor(factor)}</output>
          </span>
        </label>
        <datalist id="time-rescale-ticks">
          {TICKS.map((tick) => (
            <option key={tick} value={Math.log2(tick)} />
          ))}
        </datalist>
      </div>
      <div className={annotationStyles.actions}>
        <button type="submit" className="primary">
          <FontAwesomeIcon icon={faGauge} /> Add time scaling
        </button>
      </div>
      {invalid && (
        <p role="alert" className={annotationStyles.error}>
          {invalid}
        </p>
      )}
    </form>
  );
}
