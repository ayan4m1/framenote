'use client';

import { useMemo, type CSSProperties } from 'react';
import { PlayerControls } from '@/features/player/PlayerControls';
import { PlayerProvider, usePlayer } from '@/features/player/PlayerProvider';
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
};

// Player + annotation overlay + sidebar. Used by the owner's video page
// (with actions) and by share links (read-only).
export function AnnotationWorkspace({
  video,
  annotations,
  actions,
  pausePoints,
  pausePointActions,
  timeRescales,
  timeRescaleActions
}: {
  video: WorkspaceVideo;
  annotations: Annotation[];
  actions?: AnnotationActions;
  pausePoints: PausePoint[];
  pausePointActions?: PausePointActions;
  timeRescales: TimeRescale[];
  timeRescaleActions?: TimeRescaleActions;
}) {
  return (
    <PausePointsProvider pausePoints={pausePoints} actions={pausePointActions}>
      <TimeRescalesProvider
        timeRescales={timeRescales}
        actions={timeRescaleActions}
      >
        <Workspace video={video} annotations={annotations} actions={actions} />
      </TimeRescalesProvider>
    </PausePointsProvider>
  );
}

function Workspace({
  video,
  annotations,
  actions
}: {
  video: WorkspaceVideo;
  annotations: Annotation[];
  actions?: AnnotationActions;
}) {
  const { pausePoints } = usePausePoints();
  const pausePointsMs = useMemo(
    () => pausePoints.map((p) => p.atMs),
    [pausePoints]
  );
  const { timeRescales } = useTimeRescales();
  const aspectRatio =
    video.width && video.height ? video.width / video.height : 16 / 9;

  return (
    <PlayerProvider
      initialDurationMs={video.durationMs ?? 0}
      pausePointsMs={pausePointsMs}
      timeRescales={timeRescales}
    >
      <AnnotationsProvider annotations={annotations} actions={actions}>
        <div className={styles.workspace}>
          <div className={styles.main}>
            <div
              className={styles.stage}
              style={{ '--aspect': aspectRatio } as CSSProperties}
            >
              <VideoPlayer videoId={video.id} />
              <AnnotationOverlay />
            </div>
            <AnnotatedControls videoId={video.id} aspectRatio={aspectRatio} />
          </div>
          <aside className={styles.sidebar}>
            <AnnotationForm />
            <AnnotationList />
            <PausePointPanel />
            <TimeRescalePanel />
          </aside>
        </div>
      </AnnotationsProvider>
    </PlayerProvider>
  );
}

function AnnotatedControls({
  videoId,
  aspectRatio
}: {
  videoId: string;
  aspectRatio: number;
}) {
  const { seek, pause } = usePlayer();
  const { annotations, selectedId, select, colorOf } = useAnnotations();
  const { pausePoints } = usePausePoints();
  const { timeRescales } = useTimeRescales();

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
        if (!annotation) return;
        pause();
        seek(annotation.startMs);
        select(id);
      }}
      pausePoints={pausePoints}
      onPausePointClick={(id) => {
        const pausePoint = pausePoints.find((p) => p.id === id);
        if (!pausePoint) return;
        pause();
        seek(pausePoint.atMs);
      }}
      timeRescales={timeRescales}
    />
  );
}
