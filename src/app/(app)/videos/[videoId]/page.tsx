import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AnnotationWorkspace } from '@/features/annotations/AnnotationWorkspace';
import { requireUser } from '@/lib/auth';
import { listAnnotations } from '@/lib/dal/annotations';
import { getVideo, listShareLinks } from '@/lib/dal/videos';
import {
  createAnnotation,
  createShareLink,
  deleteAnnotation,
  deleteVideo,
  renameVideo,
  revokeShareLink,
  updateAnnotationNote
} from './actions';
import { DeleteVideoButton } from './_components/DeleteVideoButton';
import { ProcessingState } from './_components/ProcessingState';
import { ShareLinks } from './_components/ShareLinks';
import { VideoTitle } from './_components/VideoTitle';
import styles from './video.module.css';

export default function VideoPage({ params }: PageProps<'/videos/[videoId]'>) {
  return (
    <Suspense fallback={<div className={styles.skeleton} />}>
      <VideoDetail params={params} />
    </Suspense>
  );
}

async function VideoDetail({
  params
}: {
  params: PageProps<'/videos/[videoId]'>['params'];
}) {
  const { videoId } = await params;
  const user = await requireUser();
  const video = await getVideo(videoId, user.id);
  if (!video) notFound();

  const header = (
    <div className={styles.header}>
      <VideoTitle
        title={video.title}
        rename={renameVideo.bind(null, video.id)}
      />
      <DeleteVideoButton action={deleteVideo.bind(null, video.id)} />
    </div>
  );

  if (video.status !== 'READY') {
    return (
      <>
        {header}
        <ProcessingState
          videoId={video.id}
          status={video.status}
          error={video.error}
        />
      </>
    );
  }

  const [annotations, shareLinks] = await Promise.all([
    listAnnotations(video.id),
    listShareLinks(video.id)
  ]);

  return (
    <>
      {header}
      <AnnotationWorkspace
        video={video}
        annotations={annotations}
        actions={{
          create: createAnnotation.bind(null, video.id),
          updateNote: updateAnnotationNote.bind(null, video.id),
          remove: deleteAnnotation.bind(null, video.id)
        }}
      />
      <ShareLinks
        links={shareLinks}
        create={createShareLink.bind(null, video.id)}
        revoke={revokeShareLink.bind(null, video.id)}
      />
    </>
  );
}
