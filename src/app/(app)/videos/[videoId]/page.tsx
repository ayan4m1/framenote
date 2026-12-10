import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDownload } from '@fortawesome/free-solid-svg-icons';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AnnotationWorkspace } from '@/features/annotations/AnnotationWorkspace';
import { ExportClipButton } from '@/features/clips/ExportClipButton';
import { requireUser } from '@/lib/auth';
import { listAnnotations } from '@/lib/dal/annotations';
import { listClips } from '@/lib/dal/clips';
import { listPausePoints } from '@/lib/dal/pause-points';
import { listTimeRescales } from '@/lib/dal/time-rescales';
import { getVideo, listShareLinks } from '@/lib/dal/videos';
import { downloadUrl, mediaUrl } from '@/lib/media';
import {
  createAnnotation,
  createClip,
  createClipShareLink,
  createPausePoint,
  createShareLink,
  createTimeRescale,
  deleteAnnotation,
  deleteClip,
  deletePausePoint,
  movePausePoint,
  deleteTimeRescale,
  deleteVideo,
  renameVideo,
  revokeShareLink,
  updateAnnotation
} from './actions';
import { ClipsPanel } from './_components/ClipsPanel';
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
      <div className={styles.headerActions}>
        {video.status === 'READY' && (
          // Caddy serves the processed MP4; the raw upload isn't kept.
          <a
            className="button"
            href={downloadUrl(mediaUrl(video.id, 'video'))}
            download={`${video.title}.mp4`}
          >
            <FontAwesomeIcon icon={faDownload} /> Download original
          </a>
        )}
        <DeleteVideoButton action={deleteVideo.bind(null, video.id)} />
      </div>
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

  const [annotations, pausePoints, timeRescales, shareLinks, clips] =
    await Promise.all([
      listAnnotations(video.id),
      listPausePoints(video.id),
      listTimeRescales(video.id),
      listShareLinks(video.id),
      listClips(video.id)
    ]);

  return (
    <>
      {header}
      <AnnotationWorkspace
        video={video}
        annotations={annotations}
        actions={{
          create: createAnnotation.bind(null, video.id),
          update: updateAnnotation.bind(null, video.id),
          remove: deleteAnnotation.bind(null, video.id)
        }}
        pausePoints={pausePoints}
        pausePointActions={{
          create: createPausePoint.bind(null, video.id),
          move: movePausePoint.bind(null, video.id),
          remove: deletePausePoint.bind(null, video.id)
        }}
        timeRescales={timeRescales}
        timeRescaleActions={{
          create: createTimeRescale.bind(null, video.id),
          remove: deleteTimeRescale.bind(null, video.id)
        }}
        toolbarExtra={
          <ExportClipButton create={createClip.bind(null, video.id)} />
        }
      />
      <ClipsPanel
        videoId={video.id}
        title={video.title}
        clips={clips}
        remove={deleteClip.bind(null, video.id)}
        createShare={createClipShareLink.bind(null, video.id)}
        revokeShare={revokeShareLink.bind(null, video.id)}
      />
      <ShareLinks
        links={shareLinks}
        create={createShareLink.bind(null, video.id)}
        revoke={revokeShareLink.bind(null, video.id)}
      />
    </>
  );
}
