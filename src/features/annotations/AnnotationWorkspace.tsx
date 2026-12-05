'use client';

import type { CSSProperties } from 'react';
import { PlayerControls } from '@/features/player/PlayerControls';
import { PlayerProvider, usePlayer } from '@/features/player/PlayerProvider';
import { VideoPlayer } from '@/features/player/VideoPlayer';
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
  actions
}: {
  video: WorkspaceVideo;
  annotations: Annotation[];
  actions?: AnnotationActions;
}) {
  const aspectRatio =
    video.width && video.height ? video.width / video.height : 16 / 9;

  return (
    <PlayerProvider initialDurationMs={video.durationMs ?? 0}>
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
  const { annotations, selectedId, select } = useAnnotations();

  return (
    <PlayerControls
      videoId={videoId}
      aspectRatio={aspectRatio}
      markers={annotations.map((a) => ({
        id: a.id,
        startMs: a.startMs,
        endMs: annotationEndMs(a),
        selected: a.id === selectedId
      }))}
      onMarkerClick={(id) => {
        const annotation = annotations.find((a) => a.id === id);
        if (!annotation) return;
        pause();
        seek(annotation.startMs);
        select(id);
      }}
    />
  );
}
