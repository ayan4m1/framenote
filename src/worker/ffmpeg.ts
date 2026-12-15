import { spawn } from 'node:child_process';

const STDERR_TAIL = 4000;

// With onProgress, ffmpeg writes key=value progress blocks to stdout
// (-progress pipe:1) and the callback gets the output position in ms; stdout
// isn't collected then.
function run(
  command: string,
  args: string[],
  options: { cwd?: string; onProgress?: (outTimeMs: number) => void } = {}
) {
  const { onProgress } = options;
  if (onProgress) {
    args = ['-progress', 'pipe:1', '-nostats', ...args];
  }
  return new Promise<string>((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      if (!onProgress) {
        return;
      }
      const lines = stdout.split('\n');
      stdout = lines.pop() ?? '';
      for (const line of lines) {
        // Despite the name, out_time_ms is also in microseconds.
        const match = /^out_time_us=(\d+)/.exec(line);
        if (match) {
          onProgress(Number(match[1]) / 1000);
        }
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-STDERR_TAIL);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(`${command} exited with ${code}: ${stderr.trim()}`));
      }
    });
  });
}

type ProbeOutput = {
  format?: { duration?: string };
  streams?: {
    codec_type: string;
    width?: number;
    height?: number;
    duration?: string;
    avg_frame_rate?: string;
    r_frame_rate?: string;
  }[];
};

export type ProbeResult = {
  hasVideo: boolean;
  hasAudio: boolean;
  width: number | null;
  height: number | null;
  durationMs: number;
  fps: number | null;
};

// ffprobe rates are fractions like "30000/1001"; "0/0" means unknown.
function parseRate(rate: string | undefined) {
  if (!rate) {
    return null;
  }
  const [num, den = '1'] = rate.split('/');
  const fps = Number(num) / Number(den);
  return Number.isFinite(fps) && fps > 0 ? fps : null;
}

export async function probe(file: string): Promise<ProbeResult> {
  const output = await run('ffprobe', [
    '-v',
    'error',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    file
  ]);
  const data = JSON.parse(output) as ProbeOutput;
  const video = data.streams?.find((s) => s.codec_type === 'video');
  const seconds = Number(data.format?.duration ?? video?.duration ?? 0);

  return {
    hasVideo: Boolean(video),
    hasAudio: Boolean(data.streams?.some((s) => s.codec_type === 'audio')),
    width: video?.width ?? null,
    height: video?.height ?? null,
    durationMs: Number.isFinite(seconds) ? Math.round(seconds * 1000) : 0,
    fps: parseRate(video?.avg_frame_rate) ?? parseRate(video?.r_frame_rate)
  };
}

// H.264/AAC MP4 with the moov atom up front so browsers can seek over HTTP
// Range requests before the whole file downloads.
const ENCODE_ARGS = [
  '-c:v',
  'libx264',
  '-preset',
  'veryfast',
  '-crf',
  '23',
  '-pix_fmt',
  'yuv420p',
  '-c:a',
  'aac',
  '-b:a',
  '128k',
  '-movflags',
  '+faststart'
];

// Caps width at 1080p-class.
export function transcode(
  input: string,
  output: string,
  onProgress?: (outTimeMs: number) => void
) {
  return run(
    'ffmpeg',
    [
      '-y',
      '-i',
      input,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      '-vf',
      "scale='min(1920,iw)':-2",
      ...ENCODE_ARGS,
      output
    ],
    { onProgress }
  );
}

const seconds = (ms: number) => (ms / 1000).toFixed(3);

// Re-encodes [startMs, endMs) of `input`. Input-side -ss is frame-accurate
// when re-encoding and restarts timestamps at 0, so `filter` (from
// buildClipFilter) works in clip-relative time and must output [v] (and [a]
// when the input has audio). `cwd` is where the filter's relative paths
// resolve.
export function renderClip(
  input: string,
  output: string,
  options: {
    startMs: number;
    endMs: number;
    filter: string | null;
    hasAudio: boolean;
    // Extra inputs (drawing PNGs) the filter refers to as [1:v], [2:v], ...
    overlays?: string[];
    cwd?: string;
  }
) {
  const maps = options.filter
    ? ['-filter_complex', options.filter, '-map', '[v]'].concat(
        options.hasAudio ? ['-map', '[a]'] : []
      )
    : ['-map', '0:v:0', '-map', '0:a:0?'];
  return run(
    'ffmpeg',
    [
      '-y',
      '-ss',
      seconds(options.startMs),
      '-to',
      seconds(options.endMs),
      '-i',
      input,
      ...(options.overlays ?? []).flatMap((file) => ['-i', file]),
      ...maps,
      ...ENCODE_ARGS,
      output
    ],
    { cwd: options.cwd }
  );
}

export function poster(input: string, output: string, atSeconds: number) {
  return run('ffmpeg', [
    '-y',
    '-ss',
    atSeconds.toFixed(3),
    '-i',
    input,
    '-frames:v',
    '1',
    '-vf',
    "scale='min(1280,iw)':-2",
    '-q:v',
    '3',
    output
  ]);
}

// One image holding columns x rows thumbnails sampled evenly across the
// video; the client maps scrubber position to a tile (see Scrubber.tsx).
export function sprite(
  input: string,
  output: string,
  options: {
    durationMs: number;
    columns: number;
    rows: number;
    thumbWidth: number;
  }
) {
  const count = options.columns * options.rows;
  const fps = count / Math.max(options.durationMs / 1000, 0.001);
  return run('ffmpeg', [
    '-y',
    '-i',
    input,
    '-vf',
    `fps=${fps},scale=${options.thumbWidth}:-2,tile=${options.columns}x${options.rows}`,
    '-frames:v',
    '1',
    '-q:v',
    '4',
    output
  ]);
}
