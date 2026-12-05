// Largest upload tusd accepts, in bytes. Server-only: read per request.
// Set in .env (see .env.default); compose passes the same value to tusd.
export function maxUploadSize() {
  const value = Number(process.env.MAX_UPLOAD_SIZE);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error('MAX_UPLOAD_SIZE must be set to a positive byte count');
  }
  return value;
}

export function formatBytes(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${Number(value.toFixed(1))} ${units[unit]}`;
}
