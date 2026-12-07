import { spawn } from 'node:child_process';

const STDERR_TAIL = 4000;

function run(command: string, args: string[]) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-STDERR_TAIL);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`${command} exited with ${code}: ${stderr.trim()}`));
    });
  });
}

export type ProbeResult = {
  hasVideo: boolean;
  width: number | null;
  height: number | null;
  durationMs: number;
  fps: number | null;
};

// ffprobe rates are fractions like "30000/1001"; "0/0" means unknown.
function parseRate(rate: string | undefined) {
  if (!rate) return null;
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
  const data = JSON.parse(output) as {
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
  const video = data.streams?.find((s) => s.codec_type === 'video');
  const seconds = Number(data.format?.duration ?? video?.duration ?? 0);

  return {
    hasVideo: Boolean(video),
    width: video?.width ?? null,
    height: video?.height ?? null,
    durationMs: Number.isFinite(seconds) ? Math.round(seconds * 1000) : 0,
    fps: parseRate(video?.avg_frame_rate) ?? parseRate(video?.r_frame_rate)
  };
}

// H.264/AAC MP4 with the moov atom up front so browsers can seek over HTTP
// Range requests before the whole file downloads. Caps width at 1080p-class.
export function transcode(input: string, output: string) {
  return run('ffmpeg', [
    '-y',
    '-i',
    input,
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-vf',
    "scale='min(1920,iw)':-2",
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
    '+faststart',
    output
  ]);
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
