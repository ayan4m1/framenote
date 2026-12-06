'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowRight,
  faFolderOpen,
  faPause,
  faPlay,
  faRotateRight
} from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { formatBytes } from '@/lib/uploads';
import { useTusUploads, type UploadItem } from './useTusUploads';
import styles from './Uploader.module.css';

export function Uploader({ maxSize }: { maxSize: number }) {
  const { items, add, pause, resume } = useTusUploads(maxSize);
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div className={styles.uploader}>
      <div
        className={styles.dropzone}
        data-dragging={dragging || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          add(event.dataTransfer.files);
        }}
      >
        <p>Drop video files here (up to {formatBytes(maxSize)} each)</p>
        <button type="button" onClick={() => input.current?.click()}>
          <FontAwesomeIcon icon={faFolderOpen} /> Choose files
        </button>
        <input
          ref={input}
          type="file"
          accept="video/*"
          multiple
          hidden
          onChange={(event) => {
            if (event.target.files) add(event.target.files);
            event.target.value = '';
          }}
        />
      </div>

      {items.length > 0 && (
        <ul className={styles.list}>
          {items.map((item) => (
            <UploadRow
              key={item.key}
              item={item}
              onPause={() => pause(item.key)}
              onResume={() => resume(item.key)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function UploadRow({
  item,
  onPause,
  onResume
}: {
  item: UploadItem;
  onPause: () => void;
  onResume: () => void;
}) {
  const percent = Math.round(item.progress * 100);

  return (
    <li className={styles.item} data-state={item.state}>
      <div className={styles.itemHeader}>
        <span className={styles.name}>{item.name}</span>
        <span className={styles.meta}>
          {item.state === 'done' && item.videoId && (
            <Link href={`/videos/${item.videoId}`}>
              Open <FontAwesomeIcon icon={faArrowRight} />
            </Link>
          )}
          {item.state === 'uploading' && (
            <>
              {percent}%
              <button type="button" onClick={onPause}>
                <FontAwesomeIcon icon={faPause} /> Pause
              </button>
            </>
          )}
          {(item.state === 'paused' || item.state === 'error') && (
            <button type="button" onClick={onResume}>
              <FontAwesomeIcon
                icon={item.state === 'error' ? faRotateRight : faPlay}
              />{' '}
              {item.state === 'error' ? 'Retry' : 'Resume'}
            </button>
          )}
        </span>
      </div>
      {item.state !== 'rejected' && (
        <progress max={100} value={percent} className={styles.progress} />
      )}
      {item.error && <p className={styles.error}>{item.error}</p>}
    </li>
  );
}
