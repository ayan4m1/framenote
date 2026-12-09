import Link from 'next/link';
import { Suspense } from 'react';
import { VideoCard } from '@/components/VideoCard';
import { requireUser } from '@/lib/auth';
import { getUploadLimits } from '@/lib/dal/upload-limits';
import { getStorageUsed, listVideos } from '@/lib/dal/videos';
import { formatBytes } from '@/lib/uploads';
import styles from './app.module.css';
import library from './library.module.css';

export default function LibraryPage() {
  return (
    <>
      <div className={library.header}>
        <h1 className={styles.heading}>Library</h1>
        <Suspense>
          <StorageUsage />
        </Suspense>
      </div>
      <Suspense fallback={<p className={library.empty}>Loading videos…</p>}>
        <VideoGrid />
      </Suspense>
    </>
  );
}

async function StorageUsage() {
  const user = await requireUser();
  const [used, { total: limit }] = await Promise.all([
    getStorageUsed(user.id),
    getUploadLimits(user.id)
  ]);
  const ratio = Math.min(used / limit, 1);

  return (
    <div className={library.storage}>
      <span>
        {formatBytes(used)} of {formatBytes(limit)} used
      </span>
      <progress
        max={limit}
        value={Math.min(used, limit)}
        aria-label="Storage used"
        className={library.storageBar}
        data-full={ratio >= 0.9 || undefined}
      />
    </div>
  );
}

async function VideoGrid() {
  const user = await requireUser();
  const videos = await listVideos(user.id);

  if (videos.length === 0) {
    return (
      <p className={library.empty}>
        No videos yet. <Link href="/upload">Upload one</Link> to start
        annotating.
      </p>
    );
  }

  return (
    <ul className={library.grid}>
      {videos.map((video) => (
        <li key={video.id}>
          <VideoCard video={video} />
        </li>
      ))}
    </ul>
  );
}
