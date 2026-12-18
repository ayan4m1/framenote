import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDownload } from '@fortawesome/free-solid-svg-icons';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AnnotationWorkspace } from '@/features/annotations/AnnotationWorkspace';
import { ExportClipButton } from '@/features/clips/ExportClipButton';
import { requireUser } from '@/lib/auth';
import { listAnnotations } from '@/lib/dal/annotations';
import { listClips } from '@/lib/dal/clips';
import { listComments } from '@/lib/dal/comments';
import { listDrawings } from '@/lib/dal/drawings';
import { listVideoEditorGroups } from '@/lib/dal/groups';
import { listPausePoints } from '@/lib/dal/pause-points';
import { listTags } from '@/lib/dal/tags';
import { listTimeRescales } from '@/lib/dal/time-rescales';
import { getVideo, listShareLinks, listVideoTags } from '@/lib/dal/videos';
import { downloadUrl, mediaUrl } from '@/lib/media';
import {
  addTag,
  createAnnotation,
  createClip,
  createClipShareLink,
  createComment,
  createDrawing,
  createPausePoint,
  createShareLink,
  createTimeRescale,
  deleteAnnotation,
  deleteClip,
  deleteComment,
  deleteDrawing,
  deletePausePoint,
  movePausePoint,
  deleteTimeRescale,
  deleteVideo,
  removeTag,
  renameVideo,
  replyToComment,
  retryProcessing,
  revokeShareLink,
  setCommentResolved,
  setEditorGroup,
  updateAnnotation,
  updateDrawing
} from './actions';
import { ClipsPanel } from './_components/ClipsPanel';
import { DeleteVideoButton } from './_components/DeleteVideoButton';
import { EditorGroups } from './_components/EditorGroups';
import { ProcessingState } from './_components/ProcessingState';
import { ShareLinks } from './_components/ShareLinks';
import { VideoTags } from './_components/VideoTags';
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
  const video = await getVideo(videoId, user);
  if (!video) {
    notFound();
  }
  // Group members and admins can edit too; deleting and choosing groups stay
  // with the uploader, whose tags apply.
  const isUploader = video.uploaderId === user.id;
  // Server actions have to be bound with .bind (not wrapped in a closure) to
  // be passed to client components.
  const bind = <A extends unknown[], R>(
    action: (videoId: string, ...args: A) => R
  ): ((...args: A) => R) => action.bind(null, video.id);
  const [tags, allTags] = await Promise.all([
    listVideoTags(video.id),
    listTags(video.uploaderId)
  ]);

  const header = (
    <div className={styles.header}>
      <div className={styles.titleBlock}>
        <VideoTitle title={video.title} rename={bind(renameVideo)} />
        <VideoTags
          tags={tags}
          allTags={allTags}
          add={video.status === 'READY' ? bind(addTag) : undefined}
          remove={bind(removeTag)}
        />
      </div>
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
        {isUploader && <DeleteVideoButton action={bind(deleteVideo)} />}
      </div>
    </div>
  );

  if (video.status !== 'READY') {
    return (
      <>
        {header}
        {/* Keyed by status so a retry (FAILED -> PROCESSING) starts a
            fresh status stream. */}
        <ProcessingState
          key={video.status}
          videoId={video.id}
          status={video.status}
          error={video.error}
          progress={{
            phase: video.phase,
            progressPct: video.progressPct,
            phaseStartedAt: video.phaseStartedAt?.toISOString() ?? null
          }}
          retry={bind(retryProcessing)}
        />
      </>
    );
  }

  const [
    annotations,
    drawings,
    pausePoints,
    timeRescales,
    comments,
    shareLinks,
    clips,
    groups
  ] = await Promise.all([
    listAnnotations(video.id),
    listDrawings(video.id),
    listPausePoints(video.id),
    listTimeRescales(video.id),
    listComments(video.id),
    listShareLinks(video.id),
    listClips(video.id),
    isUploader ? listVideoEditorGroups(video.id, user) : null
  ]);

  return (
    <>
      {header}
      <AnnotationWorkspace
        video={video}
        annotations={annotations}
        actions={{
          create: bind(createAnnotation),
          update: bind(updateAnnotation),
          remove: bind(deleteAnnotation)
        }}
        drawings={drawings}
        drawingActions={{
          create: bind(createDrawing),
          update: bind(updateDrawing),
          remove: bind(deleteDrawing)
        }}
        pausePoints={pausePoints}
        pausePointActions={{
          create: bind(createPausePoint),
          move: bind(movePausePoint),
          remove: bind(deletePausePoint)
        }}
        timeRescales={timeRescales}
        timeRescaleActions={{
          create: bind(createTimeRescale),
          remove: bind(deleteTimeRescale)
        }}
        comments={comments}
        commentActions={{
          create: bind(createComment),
          reply: bind(replyToComment),
          setResolved: bind(setCommentResolved),
          remove: bind(deleteComment)
        }}
        toolbarExtra={<ExportClipButton create={bind(createClip)} />}
      />
      <ClipsPanel
        videoId={video.id}
        title={video.title}
        clips={clips}
        remove={bind(deleteClip)}
        createShare={bind(createClipShareLink)}
        revokeShare={bind(revokeShareLink)}
      />
      <ShareLinks
        links={shareLinks}
        create={bind(createShareLink)}
        revoke={bind(revokeShareLink)}
      />
      {groups && <EditorGroups groups={groups} set={bind(setEditorGroup)} />}
    </>
  );
}
