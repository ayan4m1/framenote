export function formatMs(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mmss = `${String(minutes).padStart(hours ? 2 : 1, '0')}:${String(seconds).padStart(2, '0')}`;
  return hours ? `${hours}:${mmss}` : mmss;
}

// Like formatMs, with milliseconds: m:ss.mmm (or h:mm:ss.mmm).
export function formatMsPrecise(ms: number) {
  const safe = Math.max(0, Math.round(ms));
  return `${formatMs(safe)}.${String(safe % 1000).padStart(3, '0')}`;
}

// Fixed-width hh:mm:ss.fff, for editable time fields.
export function formatTimecode(ms: number) {
  const safe = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(safe / 1000);
  const pad = (n: number, width = 2) => String(n).padStart(width, '0');
  return `${pad(Math.floor(totalSeconds / 3600))}:${pad(Math.floor((totalSeconds % 3600) / 60))}:${pad(totalSeconds % 60)}.${pad(safe % 1000, 3)}`;
}

// Inverse of formatMsPrecise and formatTimecode; also accepts plain seconds ("12.5") and m:ss.
// Returns null for anything else.
export function parseTime(text: string): number | null {
  const match = /^(?:(?:(\d+):)?(\d+):)?(\d+)(?:\.(\d{1,3}))?$/.exec(
    text.trim()
  );
  if (!match) {
    return null;
  }
  const [, hours, minutes, seconds, fraction] = match;
  // Below the leading unit, minutes and seconds must stay under 60.
  if (minutes !== undefined && Number(seconds) >= 60) {
    return null;
  }
  if (hours !== undefined && Number(minutes) >= 60) {
    return null;
  }
  return (
    (Number(hours ?? 0) * 3600 + Number(minutes ?? 0) * 60 + Number(seconds)) *
      1000 +
    Number((fraction ?? '').padEnd(3, '0'))
  );
}
