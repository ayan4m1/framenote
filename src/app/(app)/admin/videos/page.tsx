import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { requireAdmin } from '@/lib/auth';
import { ADMIN_VIDEOS_PAGE_SIZE, listAllVideos } from '@/lib/dal/videos';
import { adminVideoQuery, type AdminVideoQuery } from '@/lib/validation';
import { deleteSelectedVideos, deleteVideo, retryProcessing } from './actions';
import { VideoFilters } from './_components/VideoFilters';
import { VideosTable } from './_components/VideosTable';
import appStyles from '../../app.module.css';
import styles from '../../manage.module.css';

export const metadata: Metadata = { title: 'Videos · Framenote' };

export default function AdminVideosPage({
  searchParams
}: PageProps<'/admin/videos'>) {
  return (
    <>
      <h1 className={appStyles.heading}>Videos</h1>
      <section className={styles.section}>
        <Suspense>
          <VideoFilters />
        </Suspense>
        <Suspense fallback={<p className={styles.hint}>Loading videos…</p>}>
          <Videos searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}

async function Videos({
  searchParams
}: {
  searchParams: PageProps<'/admin/videos'>['searchParams'];
}) {
  await requireAdmin();
  const query = adminVideoQuery.parse(await searchParams);
  const { videos, total } = await listAllVideos(query);
  const pages = Math.max(1, Math.ceil(total / ADMIN_VIDEOS_PAGE_SIZE));

  // E.g. the last video on the final page was just deleted.
  if (videos.length === 0 && total > 0) {
    return (
      <p className={styles.hint}>
        No videos on this page.{' '}
        <Link href={pageHref(query, pages)}>Go to the last page</Link>
      </p>
    );
  }
  if (videos.length === 0) {
    const filtered = query.q || query.owner || query.status;
    return (
      <p className={styles.hint}>
        {filtered ? 'No videos match these filters.' : 'No videos yet.'}
      </p>
    );
  }

  const first = (query.page - 1) * ADMIN_VIDEOS_PAGE_SIZE + 1;
  return (
    <>
      <VideosTable
        videos={videos}
        retry={retryProcessing}
        remove={deleteVideo}
        removeSelected={deleteSelectedVideos}
      />
      <div className={styles.pager}>
        <span className={styles.hint}>
          {first}–{first + videos.length - 1} of {total} videos
        </span>
        {query.page > 1 && (
          <Link href={pageHref(query, query.page - 1)}>Previous</Link>
        )}
        {query.page < pages && (
          <Link href={pageHref(query, query.page + 1)}>Next</Link>
        )}
      </div>
    </>
  );
}

function pageHref(query: AdminVideoQuery, page: number) {
  const params = new URLSearchParams();
  if (query.q) {
    params.set('q', query.q);
  }
  if (query.owner) {
    params.set('owner', query.owner);
  }
  if (query.status) {
    params.set('status', query.status);
  }
  if (page > 1) {
    params.set('page', String(page));
  }
  return params.size ? `/admin/videos?${params}` : '/admin/videos';
}
