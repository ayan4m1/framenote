import Link from 'next/link';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { listTags } from '@/lib/dal/tags';
import { getUploadLimits } from '@/lib/dal/upload-limits';
import { countVideos, getStorageUsed, listVideos } from '@/lib/dal/videos';
import { formatBytes } from '@/lib/uploads';
import { libraryQuery } from '@/lib/validation';
import {
  deleteSelectedVideos,
  tagSelectedVideos,
  untagSelectedVideos
} from './actions';
import { LibraryFilters } from './_components/LibraryFilters';
import { LibraryGrid } from './_components/LibraryGrid';
import styles from './app.module.css';
import library from './library.module.css';

export default function LibraryPage({ searchParams }: PageProps<'/'>) {
  return (
    <>
      <div className={library.header}>
        <h1 className={styles.heading}>Library</h1>
        <Suspense>
          <StorageUsage />
        </Suspense>
      </div>
      <Suspense fallback={<p className={library.empty}>Loading videos…</p>}>
        <VideoGrid searchParams={searchParams} />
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

async function VideoGrid({
  searchParams
}: {
  searchParams: PageProps<'/'>['searchParams'];
}) {
  const user = await requireUser();
  const query = libraryQuery.parse(await searchParams);
  const [videos, tags] = await Promise.all([
    listVideos(user.id, query),
    listTags(user.id)
  ]);

  // Nothing matched: tell an empty library apart from an empty search.
  if (videos.length === 0 && (await countVideos(user.id)) === 0) {
    return (
      <p className={library.empty}>
        No videos yet. <Link href="/upload">Upload one</Link> to start
        annotating.
      </p>
    );
  }

  return (
    <>
      <LibraryFilters tags={tags} />
      {videos.length === 0 ? (
        <p className={library.empty}>No videos match these filters.</p>
      ) : (
        <LibraryGrid
          videos={videos}
          tags={tags}
          actions={{
            remove: deleteSelectedVideos,
            tag: tagSelectedVideos,
            untag: untagSelectedVideos
          }}
        />
      )}
    </>
  );
}
