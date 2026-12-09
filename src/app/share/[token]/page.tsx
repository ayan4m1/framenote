import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AnnotationWorkspace } from '@/features/annotations/AnnotationWorkspace';
import { listAnnotations } from '@/lib/dal/annotations';
import { listPausePoints } from '@/lib/dal/pause-points';
import { listTimeRescales } from '@/lib/dal/time-rescales';
import { getSharedVideo } from '@/lib/dal/videos';
import styles from './share.module.css';

export const metadata: Metadata = {
  title: 'Shared video · Framenote',
  robots: { index: false }
};

// Public, read-only view for anyone holding a valid share token.
export default function SharePage({ params }: PageProps<'/share/[token]'>) {
  return (
    <main className={styles.main}>
      <p className={styles.notice}>
        You are viewing a read-only version of this video at its share URL.
      </p>
      <Suspense fallback={<div className={styles.skeleton} />}>
        <SharedVideo params={params} />
      </Suspense>
    </main>
  );
}

async function SharedVideo({
  params
}: {
  params: PageProps<'/share/[token]'>['params'];
}) {
  const { token } = await params;
  const video = await getSharedVideo(token);
  if (!video || video.status !== 'READY') notFound();

  const [annotations, pausePoints, timeRescales] = await Promise.all([
    listAnnotations(video.id),
    listPausePoints(video.id),
    listTimeRescales(video.id)
  ]);

  return (
    <>
      <h1 className={styles.title}>{video.title}</h1>
      <AnnotationWorkspace
        video={video}
        annotations={annotations}
        pausePoints={pausePoints}
        timeRescales={timeRescales}
      />
    </>
  );
}
