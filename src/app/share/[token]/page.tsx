import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDownload } from '@fortawesome/free-solid-svg-icons';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AnnotationWorkspace } from '@/features/annotations/AnnotationWorkspace';
import { listAnnotations } from '@/lib/dal/annotations';
import { listComments } from '@/lib/dal/comments';
import { listDrawings } from '@/lib/dal/drawings';
import { listPausePoints } from '@/lib/dal/pause-points';
import { listTimeRescales } from '@/lib/dal/time-rescales';
import { getSharedVideo } from '@/lib/dal/videos';
import { clipUrl, downloadUrl } from '@/lib/media';
import { formatMs } from '@/lib/time';
import { createSharedComment, replyToSharedComment } from './actions';
import styles from './share.module.css';

export const metadata: Metadata = {
  title: 'Shared video · Framenote',
  robots: { index: false }
};

// Public, read-only view for anyone holding a valid share token.
export default function SharePage({ params }: PageProps<'/share/[token]'>) {
  return (
    <main className={styles.main}>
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
  if (!video || video.status !== 'READY') {
    notFound();
  }

  // A clip link shows just the rendered clip; annotations are burned in.
  if (video.clip) {
    const { clip } = video;
    if (clip.status !== 'READY') {
      notFound();
    }
    const range = `${formatMs(clip.startMs)}–${formatMs(clip.endMs)}`;
    const src = clipUrl(video.id, clip.id);
    return (
      <>
        <h1 className={styles.title}>
          {video.title} · clip {range}
        </h1>
        <video
          className={styles.clip}
          src={src}
          controls
          playsInline
          preload="metadata"
          style={
            video.width && video.height
              ? { aspectRatio: `${video.width} / ${video.height}` }
              : undefined
          }
        />
        <p className={styles.clipActions}>
          <a
            className="button"
            href={downloadUrl(src)}
            download={`${video.title} (${range.replace(/:/g, '.')}).mp4`}
          >
            <FontAwesomeIcon icon={faDownload} /> Download clip
          </a>
        </p>
      </>
    );
  }

  const [annotations, drawings, pausePoints, timeRescales, comments] =
    await Promise.all([
      listAnnotations(video.id),
      listDrawings(video.id),
      listPausePoints(video.id),
      listTimeRescales(video.id),
      video.allowComments ? listComments(video.id) : undefined
    ]);

  return (
    <>
      <p className={styles.notice}>
        {video.allowComments
          ? 'You are viewing this video at its share URL. You can leave comments for its owner.'
          : 'You are viewing a read-only version of this video at its share URL.'}
      </p>
      <h1 className={styles.title}>{video.title}</h1>
      <AnnotationWorkspace
        video={video}
        annotations={annotations}
        drawings={drawings}
        pausePoints={pausePoints}
        timeRescales={timeRescales}
        comments={comments}
        commentActions={
          video.allowComments
            ? {
                create: createSharedComment.bind(null, token),
                reply: replyToSharedComment.bind(null, token)
              }
            : undefined
        }
      />
    </>
  );
}
