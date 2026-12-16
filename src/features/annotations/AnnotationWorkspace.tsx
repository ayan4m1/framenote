'use client';

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import {
  PlayerControls,
  type ShortcutHelp
} from '@/features/player/PlayerControls';
import {
  DEFAULT_FPS,
  PlayerProvider,
  SPEEDS,
  usePlayer
} from '@/features/player/PlayerProvider';
import { useShortcuts } from '@/features/player/useShortcuts';
import { VideoPlayer } from '@/features/player/VideoPlayer';
import { PausePointPanel } from '@/features/pause-points/PausePointPanel';
import {
  PausePointsProvider,
  usePausePoints,
  type PausePointActions
} from '@/features/pause-points/PausePointsProvider';
import type { PausePoint } from '@/features/pause-points/types';
import { TimeRescalePanel } from '@/features/time-rescales/TimeRescalePanel';
import {
  TimeRescalesProvider,
  useTimeRescales,
  type TimeRescaleActions
} from '@/features/time-rescales/TimeRescalesProvider';
import type { TimeRescale } from '@/features/time-rescales/types';
import { CommentComposer } from '@/features/comments/CommentComposer';
import { CommentPanel } from '@/features/comments/CommentPanel';
import {
  CommentsProvider,
  useOptionalComments,
  type CommentActions
} from '@/features/comments/CommentsProvider';
import type { Comment } from '@/features/comments/types';
import commentStyles from '@/features/comments/comments.module.css';
import { DrawingCanvas, DrawingImages } from '@/features/drawings/DrawingLayer';
import { DrawingPanel } from '@/features/drawings/DrawingPanel';
import {
  DrawingsProvider,
  useDrawings,
  type DrawingActions
} from '@/features/drawings/DrawingsProvider';
import type { Drawing } from '@/features/drawings/types';
import { AnnotationForm } from './AnnotationForm';
import { AnnotationList } from './AnnotationList';
import { AnnotationOverlay } from './AnnotationOverlay';
import {
  AnnotationsProvider,
  useAnnotations,
  type AnnotationActions
} from './AnnotationsProvider';
import { annotationEndMs, type Annotation } from './types';
import styles from './annotations.module.css';

type WorkspaceVideo = {
  id: string;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  fps: number | null;
};

// Shown in the shortcut help; `owner` ones need edit rights and `comment`
// ones need comments to be open.
const SHORTCUTS: (ShortcutHelp & { owner?: boolean; comment?: boolean })[] = [
  { keys: 'Space / K', action: 'Play / pause' },
  { keys: 'J / L', action: 'Back / forward 5 s' },
  { keys: ', / .', action: 'Previous / next frame' },
  { keys: '← / →', action: 'Previous / next frame (Shift: 1 s)' },
  { keys: '< / >', action: 'Slower / faster' },
  { keys: 'M', action: 'Mute' },
  { keys: 'F', action: 'Fullscreen' },
  { keys: '[ / ]', action: 'Set loop start / end' },
  { keys: '\\', action: 'Clear loop' },
  { keys: 'P', action: 'Add pause point here', owner: true },
  { keys: 'C', action: 'Comment at current time', comment: true },
  { keys: 'Delete', action: 'Delete selected annotation', owner: true },
  { keys: 'Esc', action: 'Cancel drawing / placing / deselect' },
  { keys: '?', action: 'Show / hide shortcuts' }
];

// Player + annotation overlay + sidebar. Used by the owner's video page
// (with actions) and by share links (read-only). `toolbarExtra` renders in
// the player toolbar, inside the workspace providers.
export function AnnotationWorkspace({
  video,
  annotations,
  actions,
  drawings,
  drawingActions,
  pausePoints,
  pausePointActions,
  timeRescales,
  timeRescaleActions,
  comments,
  commentActions,
  toolbarExtra
}: {
  video: WorkspaceVideo;
  annotations: Annotation[];
  actions?: AnnotationActions;
  drawings: Drawing[];
  drawingActions?: DrawingActions;
  pausePoints: PausePoint[];
  pausePointActions?: PausePointActions;
  timeRescales: TimeRescale[];
  timeRescaleActions?: TimeRescaleActions;
  // Leave out to hide comments entirely (e.g. share links without them).
  comments?: Comment[];
  commentActions?: CommentActions;
  toolbarExtra?: ReactNode;
}) {
  return (
    <PausePointsProvider pausePoints={pausePoints} actions={pausePointActions}>
      <TimeRescalesProvider
        timeRescales={timeRescales}
        actions={timeRescaleActions}
      >
        <Workspace
          video={video}
          annotations={annotations}
          actions={actions}
          drawings={drawings}
          drawingActions={drawingActions}
          comments={comments}
          commentActions={commentActions}
          toolbarExtra={toolbarExtra}
        />
      </TimeRescalesProvider>
    </PausePointsProvider>
  );
}

function Workspace({
  video,
  annotations,
  actions,
  drawings,
  drawingActions,
  comments,
  commentActions,
  toolbarExtra
}: {
  video: WorkspaceVideo;
  annotations: Annotation[];
  actions?: AnnotationActions;
  drawings: Drawing[];
  drawingActions?: DrawingActions;
  comments?: Comment[];
  commentActions?: CommentActions;
  toolbarExtra?: ReactNode;
}) {
  const { pausePoints } = usePausePoints();
  const pausePointsMs = useMemo(
    () => pausePoints.map((p) => p.atMs),
    [pausePoints]
  );
  const { timeRescales } = useTimeRescales();
  const aspectRatio =
    video.width && video.height ? video.width / video.height : 16 / 9;
  const layout = (
    <WorkspaceLayout
      videoId={video.id}
      videoWidth={video.width}
      videoHeight={video.height}
      aspectRatio={aspectRatio}
      toolbarExtra={toolbarExtra}
    />
  );

  return (
    <PlayerProvider
      initialDurationMs={video.durationMs ?? 0}
      fps={video.fps ?? DEFAULT_FPS}
      pausePointsMs={pausePointsMs}
      timeRescales={timeRescales}
    >
      <AnnotationsProvider annotations={annotations} actions={actions}>
        <DrawingsProvider drawings={drawings} actions={drawingActions}>
          {comments ? (
            <CommentsProvider comments={comments} actions={commentActions}>
              {layout}
            </CommentsProvider>
          ) : (
            layout
          )}
        </DrawingsProvider>
      </AnnotationsProvider>
    </PlayerProvider>
  );
}

function WorkspaceLayout({
  videoId,
  videoWidth,
  videoHeight,
  aspectRatio,
  toolbarExtra
}: {
  videoId: string;
  videoWidth: number | null;
  videoHeight: number | null;
  aspectRatio: number;
  toolbarExtra?: ReactNode;
}) {
  const { fullscreenRef } = usePlayer();
  const comments = useOptionalComments();
  const [helpOpen, setHelpOpen] = useState(false);
  const toggleHelp = () => setHelpOpen((open) => !open);

  return (
    <div className={styles.workspace}>
      <WorkspaceShortcuts helpOpen={helpOpen} onToggleHelp={toggleHelp} />
      <div className={styles.primary}>
        <div ref={fullscreenRef} className={styles.main}>
          <div
            className={styles.stage}
            style={{ '--aspect': aspectRatio } as CSSProperties}
          >
            <VideoPlayer videoId={videoId} />
            <DrawingImages />
            <AnnotationOverlay />
            <DrawingCanvas videoWidth={videoWidth} videoHeight={videoHeight} />
          </div>
          <AnnotatedControls
            videoId={videoId}
            aspectRatio={aspectRatio}
            helpOpen={helpOpen}
            onToggleHelp={toggleHelp}
            toolbarExtra={toolbarExtra}
          />
        </div>
        {/* Outside the fullscreen element, so it stays out of fullscreen. */}
        {comments && (
          <div className={commentStyles.section}>
            <CommentComposer />
            <CommentPanel />
          </div>
        )}
      </div>
      <aside className={styles.sidebar}>
        <AnnotationForm />
        <AnnotationList />
        <DrawingPanel />
        <PausePointPanel />
        <TimeRescalePanel />
      </aside>
    </div>
  );
}

function WorkspaceShortcuts({
  helpOpen,
  onToggleHelp
}: {
  helpOpen: boolean;
  onToggleHelp: () => void;
}) {
  const player = usePlayer();
  const {
    readOnly,
    selectedId,
    select,
    placing,
    setPlacing,
    draft,
    setDraft,
    remove
  } = useAnnotations();
  const drawings = useDrawings();
  const pausePoints = usePausePoints();
  const comments = useOptionalComments();

  const changeSpeed = (step: number) => {
    const index = SPEEDS.findIndex((s) => s === player.speed);
    const next = Math.min(SPEEDS.length - 1, Math.max(0, index + step));
    player.setSpeed(SPEEDS[index === -1 ? SPEEDS.indexOf(1) : next]);
  };
  const deleteSelected = () => {
    if (readOnly || selectedId === null) {
      return false;
    }
    remove(selectedId);
  };

  useShortcuts({
    ' ': player.toggle,
    k: player.toggle,
    j: () => player.seekBy(-5000),
    l: () => player.seekBy(5000),
    ',': () => player.stepFrames(-1),
    '.': () => player.stepFrames(1),
    ArrowLeft: (event) =>
      event.shiftKey ? player.seekBy(-1000) : player.stepFrames(-1),
    ArrowRight: (event) =>
      event.shiftKey ? player.seekBy(1000) : player.stepFrames(1),
    '<': () => changeSpeed(-1),
    '>': () => changeSpeed(1),
    m: player.toggleMute,
    f: player.toggleFullscreen,
    '[': () => player.setLoopPoint('a'),
    ']': () => player.setLoopPoint('b'),
    '\\': player.clearLoop,
    p: () => {
      if (pausePoints.readOnly) {
        return false;
      }
      pausePoints.add(player.currentMs);
    },
    c: () => {
      if (!comments?.canPost) {
        return false;
      }
      player.pause();
      comments.composerRef.current?.focus();
    },
    Delete: deleteSelected,
    Backspace: deleteSelected,
    Escape: () => {
      if (helpOpen) {
        onToggleHelp();
      } else if (drawings.editing) {
        drawings.cancel();
      } else if (placing) {
        setPlacing(false);
      } else if (draft) {
        setDraft(null);
      } else if (selectedId !== null) {
        select(null);
      } else {
        return false;
      }
    },
    '?': onToggleHelp
  });

  return null;
}

function AnnotatedControls({
  videoId,
  aspectRatio,
  helpOpen,
  onToggleHelp,
  toolbarExtra
}: {
  videoId: string;
  aspectRatio: number;
  helpOpen: boolean;
  onToggleHelp: () => void;
  toolbarExtra?: ReactNode;
}) {
  const { seek, pause } = usePlayer();
  const { annotations, readOnly, selectedId, select, colorOf, update } =
    useAnnotations();
  const pausePoints = usePausePoints();
  const { timeRescales } = useTimeRescales();
  const comments = useOptionalComments();

  return (
    <PlayerControls
      videoId={videoId}
      aspectRatio={aspectRatio}
      markers={annotations.map((a) => ({
        id: a.id,
        startMs: a.startMs,
        endMs: annotationEndMs(a),
        color: colorOf(a),
        selected: a.id === selectedId
      }))}
      onMarkerClick={(id) => {
        if (id === selectedId) {
          select(null);
          return;
        }
        const annotation = annotations.find((a) => a.id === id);
        if (!annotation) {
          return;
        }
        pause();
        seek(annotation.startMs);
        select(id);
      }}
      // Instant annotations become explicit ranges, matching what was drawn.
      onMarkerResize={readOnly ? undefined : update}
      pausePoints={pausePoints.pausePoints}
      onPausePointClick={(id) => {
        const pausePoint = pausePoints.pausePoints.find((p) => p.id === id);
        if (!pausePoint) {
          return;
        }
        pause();
        seek(pausePoint.atMs);
      }}
      onPausePointMove={pausePoints.readOnly ? undefined : pausePoints.move}
      timeRescales={timeRescales}
      comments={comments?.comments}
      onCommentClick={(id) => {
        const comment = comments?.comments.find((c) => c.id === id);
        if (!comment) {
          return;
        }
        pause();
        seek(comment.atMs);
      }}
      shortcuts={SHORTCUTS.filter(
        (s) => (!s.owner || !readOnly) && (!s.comment || comments?.canPost)
      )}
      helpOpen={helpOpen}
      onToggleHelp={onToggleHelp}
      toolbarExtra={toolbarExtra}
    />
  );
}
