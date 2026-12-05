import Link from 'next/link';
import { Suspense } from 'react';
import { VideoCard } from '@/components/VideoCard';
import { requireUser } from '@/lib/auth';
import { listVideos } from '@/lib/dal/videos';
import styles from './app.module.css';
import library from './library.module.css';

export default function LibraryPage() {
  return (
    <>
      <h1 className={styles.heading}>Library</h1>
      <Suspense fallback={<p className={library.empty}>Loading videos…</p>}>
        <VideoGrid />
      </Suspense>
    </>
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
