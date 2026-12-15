import 'server-only';
import { randomBytes } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  MAX_DRAWING_BYTES,
  MAX_DRAWING_SIDE
} from '@/features/drawings/constants';
import { drawingInput, type DrawingInput } from '@/lib/validation';
import { drawingFile, drawingsDir } from '@/worker/paths';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

type DrawingForm =
  | { ok: true; input: DrawingInput; bytes: Uint8Array }
  | { ok: false; error: string };

// Reads what DrawingsProvider submits: start, end (empty for a single
// moment), color and the PNG as `image`. The PNG is checked by its header
// rather than its claimed type, since the request may not come from our UI.
export async function readDrawingForm(
  formData: FormData
): Promise<DrawingForm> {
  const end = formData.get('end');
  const parsed = drawingInput.safeParse({
    startMs: Number(formData.get('start')),
    endMs: end === null || end === '' ? null : Number(end),
    color: formData.get('color')
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid input.'
    };
  }

  const image = formData.get('image');
  if (!(image instanceof Blob) || image.size === 0) {
    return { ok: false, error: 'The drawing is missing.' };
  }
  if (image.size > MAX_DRAWING_BYTES) {
    return { ok: false, error: 'The drawing is too large to save.' };
  }
  const bytes = new Uint8Array(await image.arrayBuffer());
  // Signature, then the IHDR chunk: length, type, width, height.
  const isPng =
    bytes.length >= 24 &&
    PNG_SIGNATURE.every((b, i) => bytes[i] === b) &&
    String.fromCharCode(...bytes.subarray(12, 16)) === 'IHDR';
  if (!isPng) {
    return { ok: false, error: 'The drawing must be a PNG image.' };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (
    !width ||
    !height ||
    width > MAX_DRAWING_SIDE ||
    height > MAX_DRAWING_SIDE
  ) {
    return {
      ok: false,
      error: `Drawings can be at most ${MAX_DRAWING_SIDE} pixels on a side.`
    };
  }
  return { ok: true, input: parsed.data, bytes };
}

// Writes the PNG under a fresh random name and returns its VideoDrawing.path.
// The partial file is renamed into place so Caddy never serves half of one.
export async function writeDrawing(videoId: string, bytes: Uint8Array) {
  const dir = drawingsDir(videoId);
  await mkdir(dir, { recursive: true });
  const name = `${randomBytes(16).toString('base64url')}.png`;
  const file = path.join(dir, name);
  await writeFile(`${file}.partial`, bytes);
  await rename(`${file}.partial`, file);
  return `${videoId}/drawings/${name}`;
}

export async function removeDrawingFile(relPath: string) {
  await rm(drawingFile(relPath), { force: true });
}
