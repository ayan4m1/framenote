// Default largest upload, in bytes; LimitGroup.maxUploadSize overrides it.
// Server-only: read per request. Set in .env (see .env.default).
export function maxUploadSize() {
  const value = Number(process.env.MAX_UPLOAD_SIZE);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error('MAX_UPLOAD_SIZE must be set to a positive byte count');
  }
  return value;
}

// Largest upload tusd accepts at all (its -max-size), so the most a limit group's
// per-file limit can be raised to. Server-only: read per request. Defaults to
// MAX_UPLOAD_SIZE, matching docker-compose.yml.
export function uploadSizeCap() {
  const fallback = maxUploadSize();
  const raw = process.env.UPLOAD_SIZE_CAP;
  if (!raw) {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < fallback) {
    throw new Error(
      'UPLOAD_SIZE_CAP must be a byte count no smaller than MAX_UPLOAD_SIZE'
    );
  }
  return value;
}

// Default total bytes of uploads one user may store at once;
// LimitGroup.maxTotalUploadSize overrides it. Server-only: read per request.
// Defaults to 2 GB, matching docker-compose.yml.
export function maxUserUploadSize() {
  const raw = process.env.MAX_USER_UPLOAD_SIZE;
  if (!raw) {
    return 2 * 1000 ** 3;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error('MAX_USER_UPLOAD_SIZE must be a positive byte count');
  }
  return value;
}

export function formatBytes(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${Number(value.toFixed(1))} ${units[unit]}`;
}
