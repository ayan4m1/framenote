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
  const video = await getVideo(videoId, user.id);
  if (!video) {
    notFound();
  }
  // Group members can edit too; deleting and choosing groups stay with the
  // uploader, whose tags apply.
  const isUploader = video.uploaderId === user.id;
  const [tags, allTags] = await Promise.all([
    listVideoTags(video.id),
    listTags(video.uploaderId)
  ]);

  const header = (
    <div className={styles.header}>
      <div className={styles.titleBlock}>
        <VideoTitle
          title={video.title}
          rename={renameVideo.bind(null, video.id)}
        />
        <VideoTags
          tags={tags}
          allTags={allTags}
          add={
            video.status === 'READY' ? addTag.bind(null, video.id) : undefined
          }
          remove={removeTag.bind(null, video.id)}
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
        {isUploader && (
          <DeleteVideoButton action={deleteVideo.bind(null, video.id)} />
        )}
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
          retry={retryProcessing.bind(null, video.id)}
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
          create: createAnnotation.bind(null, video.id),
          update: updateAnnotation.bind(null, video.id),
          remove: deleteAnnotation.bind(null, video.id)
        }}
        drawings={drawings}
        drawingActions={{
          create: createDrawing.bind(null, video.id),
          update: updateDrawing.bind(null, video.id),
          remove: deleteDrawing.bind(null, video.id)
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
        comments={comments}
        commentActions={{
          create: createComment.bind(null, video.id),
          reply: replyToComment.bind(null, video.id),
          setResolved: setCommentResolved.bind(null, video.id),
          remove: deleteComment.bind(null, video.id)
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
      {groups && (
        <EditorGroups
          groups={groups}
          set={setEditorGroup.bind(null, video.id)}
        />
      )}
    </>
  );
}
