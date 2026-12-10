'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload } from 'tus-js-client';
import { formatBytes } from '@/lib/uploads';

export type UploadItem = {
  key: string;
  name: string;
  size: number;
  progress: number;
  state: 'uploading' | 'paused' | 'done' | 'error' | 'rejected';
  videoId?: string;
  error?: string;
};

// tusd is served by Caddy under /files/ on the same origin, so the session
// cookie goes along and the pre-create hook can authorize the upload.
const ENDPOINT = '/files/';

export function useTusUploads(maxSize: number) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const uploads = useRef(new Map<string, Upload>());

  const patch = useCallback((key: string, change: Partial<UploadItem>) => {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...change } : item))
    );
  }, []);

  const add = useCallback(
    (files: Iterable<File>) => {
      for (const file of files) {
        const key = crypto.randomUUID();

        // tusd would refuse it anyway; fail fast instead of after creation.
        if (file.size > maxSize) {
          setItems((current) => [
            ...current,
            {
              key,
              name: file.name,
              size: file.size,
              progress: 0,
              state: 'rejected',
              error: `File is ${formatBytes(file.size)}; the upload limit is ${formatBytes(maxSize)}.`
            }
          ]);
          continue;
        }

        const upload = new Upload(file, {
          endpoint: ENDPOINT,
          chunkSize: 50 * 1024 * 1024,
          retryDelays: [0, 1000, 3000, 5000, 10000],
          removeFingerprintOnSuccess: true,
          metadata: {
            filename: file.name,
            filetype: file.type || 'application/octet-stream'
          },
          onProgress: (sent, total) =>
            patch(key, { progress: total ? sent / total : 0 }),
          onSuccess: () => {
            // The pre-create hook sets the upload ID to the new video's ID.
            const videoId = upload.url?.split('/').filter(Boolean).pop();
            patch(key, { state: 'done', progress: 1, videoId });
          },
          onError: (error) => {
            const body = (
              error as { originalResponse?: { getBody(): string } | null }
            ).originalResponse?.getBody();
            patch(key, { state: 'error', error: body || error.message });
          }
        });

        uploads.current.set(key, upload);
        setItems((current) => [
          ...current,
          {
            key,
            name: file.name,
            size: file.size,
            progress: 0,
            state: 'uploading'
          }
        ]);

        // Resume an interrupted upload of the same file if tus remembers one.
        upload.findPreviousUploads().then((previous) => {
          if (previous[0]) {
            upload.resumeFromPreviousUpload(previous[0]);
          }
          upload.start();
        });
      }
    },
    [maxSize, patch]
  );

  const pause = useCallback(
    (key: string) => {
      uploads.current.get(key)?.abort();
      patch(key, { state: 'paused' });
    },
    [patch]
  );

  const resume = useCallback(
    (key: string) => {
      uploads.current.get(key)?.start();
      patch(key, { state: 'uploading', error: undefined });
    },
    [patch]
  );

  const dismiss = useCallback((key: string) => {
    uploads.current.delete(key);
    setItems((current) => current.filter((item) => item.key !== key));
  }, []);

  useEffect(() => {
    const active = uploads.current;
    return () => active.forEach((upload) => upload.abort());
  }, []);

  return { items, add, pause, resume, dismiss };
}
