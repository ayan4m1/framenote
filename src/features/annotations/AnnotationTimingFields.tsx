'use client';

import { useState, type FormEvent } from 'react';
import { formatTimecode, parseTime } from '@/lib/time';
import type { Annotation } from './types';
import styles from './annotations.module.css';

type Timing = Pick<Annotation, 'startMs' | 'endMs'>;

// Reads the fields below from a submitted form; null if either doesn't parse.
// Duration 0 makes an instant annotation (endMs = null).
export function readTiming(formData: FormData): Timing | null {
  const startMs = parseTime(String(formData.get('start') ?? ''));
  const durationMs = parseTime(String(formData.get('duration') ?? ''));
  if (startMs === null || durationMs === null) {
    return null;
  }
  return { startMs, endMs: durationMs ? startMs + durationMs : null };
}

// onSubmit guard: a form action resets the form, which would lose the note
// over a typo in a time field, so don't submit until the times parse.
export function preventInvalidTiming(event: FormEvent<HTMLFormElement>) {
  if (!readTiming(new FormData(event.currentTarget))) {
    event.preventDefault();
  }
}

// Start and duration as hh:mm:ss.fff text. Changing the start keeps the
// duration (the end moves with it); changing the duration moves the end.
export function AnnotationTimingFields({
  startMs,
  endMs,
  onChange
}: Timing & { onChange(timing: Timing): void }) {
  const durationMs = endMs === null ? 0 : endMs - startMs;

  return (
    <div className={styles.timing}>
      <TimeField
        label="Start"
        name="start"
        ms={startMs}
        onCommit={(start) =>
          onChange({
            startMs: start,
            endMs: durationMs ? start + durationMs : null
          })
        }
      />
      <TimeField
        label="Duration"
        name="duration"
        ms={durationMs}
        onCommit={(duration) =>
          onChange({ startMs, endMs: duration ? startMs + duration : null })
        }
      />
      <span className={styles.hint}>
        {endMs === null ? 'Single moment' : `Ends at ${formatTimecode(endMs)}`}
      </span>
    </div>
  );
}

// Typed text overrides the formatted value until it's committed (blur or
// Enter) or the value changes from outside.
function TimeField({
  label,
  name,
  ms,
  onCommit
}: {
  label: string;
  name: string;
  ms: number;
  onCommit(ms: number): void;
}) {
  const [edit, setEdit] = useState<{ text: string; ms: number } | null>(null);
  const text = edit && edit.ms === ms ? edit.text : formatTimecode(ms);
  const invalid = parseTime(text) === null;

  const commit = () => {
    const value = parseTime(text);
    if (value === null) {
      return;
    }
    setEdit(null);
    if (value !== ms) {
      onCommit(value);
    }
  };

  return (
    <label className={styles.timeField}>
      <span>{label}</span>
      <input
        name={name}
        value={text}
        onChange={(event) => setEdit({ text: event.target.value, ms })}
        onBlur={commit}
        onKeyDown={(event) => {
          // Commit instead of submitting the whole form.
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          }
        }}
        aria-invalid={invalid || undefined}
        title="hh:mm:ss.fff"
        spellCheck={false}
        autoComplete="off"
      />
    </label>
  );
}
