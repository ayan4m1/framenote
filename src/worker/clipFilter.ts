import {
  annotationEndMs,
  textColorOn,
  type Annotation
} from '@/features/annotations/types';
import { PAUSE_HOLD_MS } from '@/features/clips/constants';
import type { TimeRescale } from '@/features/time-rescales/types';

// Longest label burned into a clip; the player ellipsizes long notes too.
const LABEL_MAX_CHARS = 60;

export type ClipAnnotation = Pick<
  Annotation,
  'startMs' | 'endMs' | 'x' | 'y' | 'width' | 'height' | 'color'
> & {
  // drawtext reads the note from this file, relative to ffmpeg's cwd, so no
  // user text ever goes through filter graph escaping.
  labelFile: string;
};

// A drawn annotation's PNG (absolute path), overlaid while it's visible. Its
// ffmpeg input index follows its position in `drawings`, after the video.
export type ClipDrawing = {
  startMs: number;
  endMs: number | null;
  file: string;
};

type Segment = {
  fromMs: number;
  toMs: number;
  factor: number;
  holdBefore: boolean;
  holdAfter: boolean;
};

// The note as it appears in the clip: one line, ellipsized like the player.
export function clipLabel(note: string) {
  const line = note.replace(/\s+/g, ' ').trim();
  return line.length > LABEL_MAX_CHARS
    ? `${line.slice(0, LABEL_MAX_CHARS - 1).trimEnd()}…`
    : line;
}

// For option values: quoting protects graph-level characters and \: keeps
// option parsing from splitting Windows drive letters.
function filterPath(file: string) {
  return `'${file.replace(/\\/g, '/').replace(/:/g, '\\:')}'`;
}

// ffmpeg colors take 0xRRGGBB rather than CSS #rrggbb.
const ffColor = (hex: string) => `0x${hex.slice(1)}`;

const sec = (ms: number) => Number((ms / 1000).toFixed(3));

// Box outline + tinted fill + label above it, matching AnnotationOverlay and
// annotations.module.css. Times are already clip-relative.
function drawAnnotation(
  a: ClipAnnotation,
  fromMs: number,
  toMs: number,
  frameHeight: number,
  fontFile: string
) {
  const enable = `enable='between(t,${sec(fromMs)},${sec(toMs)})'`;
  const color = ffColor(a.color);
  const border = Math.max(2, Math.round(frameHeight / 360));
  const fontSize = Math.max(12, Math.round(frameHeight / 40));
  const pad = Math.round(fontSize / 3);
  const box = `x=iw*${a.x}:y=ih*${a.y}:w=iw*${a.width}:h=ih*${a.height}`;
  const text = textColorOn(a.color) === '#000' ? 'black' : 'white';
  return [
    `drawbox=${box}:color=${color}@0.12:t=fill:${enable}`,
    `drawbox=${box}:color=${color}:t=${border}:${enable}`,
    [
      `drawtext=fontfile=${filterPath(fontFile)}`,
      `textfile=${filterPath(a.labelFile)}`,
      'expansion=none',
      `fontsize=${fontSize}`,
      `fontcolor=${text}`,
      'box=1',
      `boxcolor=${color}`,
      `boxborderw=${pad}`,
      // Above the box's top-left corner, kept inside the frame.
      `x='max(${pad},min(w*${a.x},w-tw-${pad}))'`,
      `y='max(${pad},h*${a.y}-th-${pad})'`,
      enable
    ].join(':')
  ].join(',');
}

// Splits [0, lengthMs) at rescale edges and pause points. Cuts closer than
// `minGapMs` (about a frame) merge, since a segment needs at least one frame.
function buildSegments(
  lengthMs: number,
  rescales: Pick<TimeRescale, 'startMs' | 'endMs' | 'factor'>[],
  pausesMs: number[],
  minGapMs: number
): Segment[] {
  const cuts = [...rescales.flatMap((r) => [r.startMs, r.endMs]), ...pausesMs]
    .filter((ms) => ms > 0 && ms < lengthMs)
    .sort((a, b) => a - b);

  const bounds = [0];
  for (const ms of cuts) {
    if (
      ms - bounds[bounds.length - 1] >= minGapMs &&
      lengthMs - ms >= minGapMs
    ) {
      bounds.push(ms);
    }
  }
  bounds.push(lengthMs);

  const nearest = (ms: number) =>
    bounds.reduce((best, b) =>
      Math.abs(b - ms) < Math.abs(best - ms) ? b : best
    );
  const holds = new Set(pausesMs.map(nearest));

  // A hold freezes the frame at the pause point, which starts the next
  // segment (like the player halting on it); only a pause at the very end
  // holds the last frame instead.
  return bounds.slice(0, -1).map((fromMs, i) => {
    const toMs = bounds[i + 1];
    const mid = (fromMs + toMs) / 2;
    const rescale = rescales.find((r) => r.startMs <= mid && mid < r.endMs);
    return {
      fromMs,
      toMs,
      factor: rescale?.factor ?? 1,
      holdBefore: holds.has(fromMs),
      holdAfter: toMs === lengthMs && holds.has(toMs)
    };
  });
}

// atempo takes 0.5..100 per instance, so slower rates chain.
function atempo(factor: number) {
  const filters: string[] = [];
  let rest = factor;
  while (rest < 0.5) {
    filters.push('atempo=0.5');
    rest /= 0.5;
  }
  if (Math.abs(rest - 1) > 1e-6) {
    filters.push(`atempo=${Number(rest.toFixed(6))}`);
  }
  return filters;
}

// The -filter_complex for a clip, or null when a plain trim will do. Every
// time in the input is in source milliseconds; the graph works in
// clip-relative time (see renderClip in ffmpeg.ts). Outputs [v], plus [a]
// when `hasAudio`.
export function buildClipFilter(options: {
  startMs: number;
  endMs: number;
  annotations: ClipAnnotation[];
  drawings: ClipDrawing[];
  rescales: Pick<TimeRescale, 'startMs' | 'endMs' | 'factor'>[];
  pausePointsMs: number[];
  hasAudio: boolean;
  frameWidth: number;
  frameHeight: number;
  fps: number;
  fontFile: string;
}): string | null {
  const { startMs, endMs, hasAudio } = options;
  const lengthMs = endMs - startMs;
  const relative = (ms: number) =>
    Math.min(lengthMs, Math.max(0, ms - startMs));

  const annotations = options.annotations.filter(
    (a) => a.startMs <= endMs && annotationEndMs(a) >= startMs
  );
  // Inputs are numbered by position in options.drawings, so keep the index.
  const drawings = options.drawings
    .map((d, i) => ({ ...d, input: i + 1 }))
    .filter((d) => d.startMs <= endMs && annotationEndMs(d) >= startMs);
  const rescales = options.rescales
    .filter((r) => r.startMs < endMs && r.endMs > startMs)
    .map((r) => ({
      startMs: relative(r.startMs),
      endMs: relative(r.endMs),
      factor: r.factor
    }));
  const pausesMs = options.pausePointsMs
    .filter((ms) => ms >= startMs && ms <= endMs)
    .map(relative);

  if (
    !annotations.length &&
    !drawings.length &&
    !rescales.length &&
    !pausesMs.length
  ) {
    return null;
  }

  const graph: string[] = [];
  let video = '[0:v]';
  // Drawings go under the annotation boxes, as in the player.
  drawings.forEach((d, i) => {
    const enable = `enable='between(t,${sec(relative(d.startMs))},${sec(relative(annotationEndMs(d)))})'`;
    graph.push(
      `[${d.input}:v]scale=${options.frameWidth}:${options.frameHeight},format=rgba[d${i}]`,
      `${video}[d${i}]overlay=0:0:eof_action=repeat:${enable}[vd${i}]`
    );
    video = `[vd${i}]`;
  });
  if (annotations.length) {
    const draws = annotations.map((a) =>
      drawAnnotation(
        a,
        relative(a.startMs),
        relative(annotationEndMs(a)),
        options.frameHeight,
        options.fontFile
      )
    );
    graph.push(`${video}${draws.join(',')}[vb]`);
    video = '[vb]';
  }

  const segments = buildSegments(
    lengthMs,
    rescales,
    pausesMs,
    Math.ceil(1000 / options.fps)
  );
  const n = segments.length;
  const holdSec = sec(PAUSE_HOLD_MS);
  const frameRate = Number(options.fps.toFixed(5));

  if (n > 1) {
    graph.push(
      `${video}split=${n}${segments.map((_, i) => `[v${i}]`).join('')}`
    );
    if (hasAudio) {
      graph.push(
        `[0:a]asplit=${n}${segments.map((_, i) => `[a${i}]`).join('')}`
      );
    }
  }

  const outputs: string[] = [];
  segments.forEach((s, i) => {
    const vIn = n > 1 ? `[v${i}]` : video;
    const aIn = n > 1 ? `[a${i}]` : '[0:a]';
    const vOut = n > 1 ? `[vo${i}]` : '[v]';
    const aOut = n > 1 ? `[ao${i}]` : '[a]';
    const range = `start=${sec(s.fromMs)}:end=${sec(s.toMs)}`;

    // setpts leaves the frame rate unknown, which makes tpad (ffmpeg 7+) pad
    // zero frames and slowed segments come out variable-rate; fps restores a
    // constant rate. Holds come after the speed change, so they last
    // PAUSE_HOLD_MS whatever the segment's rate.
    const v = [
      `trim=${range}`,
      s.factor === 1
        ? 'setpts=PTS-STARTPTS'
        : `setpts=(PTS-STARTPTS)/${s.factor}`,
      `fps=${frameRate}`
    ];
    if (s.holdBefore) {
      v.push(`tpad=start_mode=clone:start_duration=${holdSec}`);
    }
    if (s.holdAfter) {
      v.push(`tpad=stop_mode=clone:stop_duration=${holdSec}`);
    }
    graph.push(`${vIn}${v.join(',')}${vOut}`);
    outputs.push(vOut);

    if (hasAudio) {
      const a = [`atrim=${range}`, 'asetpts=PTS-STARTPTS', ...atempo(s.factor)];
      if (s.holdBefore) {
        a.push(`adelay=${PAUSE_HOLD_MS}:all=1`);
      }
      if (s.holdAfter) {
        a.push(`apad=pad_dur=${holdSec}`);
      }
      graph.push(`${aIn}${a.join(',')}${aOut}`);
      outputs.push(aOut);
    }
  });

  if (n > 1) {
    graph.push(
      `${outputs.join('')}concat=n=${n}:v=1:a=${hasAudio ? 1 : 0}[v]${hasAudio ? '[a]' : ''}`
    );
  }
  return graph.join(';');
}
