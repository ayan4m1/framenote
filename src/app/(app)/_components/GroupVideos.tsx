import Link from 'next/link';
import type { VideoStatus } from '@/generated/prisma/enums';
import type { GroupVideoSummary } from '@/lib/dal/groups';
import styles from '../manage.module.css';

const STATUS_LABELS: Record<VideoStatus, string> = {
  UPLOADING: 'Uploading',
  PROCESSING: 'Processing',
  READY: 'Ready',
  FAILED: 'Failed'
};

// Videos shared with a group, for the admin and members' group pages. Group
// members and admins can both edit them, so names link to the editor.
export function GroupVideos({ videos }: { videos: GroupVideoSummary[] }) {
  return (
    <section className={styles.section}>
      <h2>Videos ({videos.length})</h2>
      {videos.length === 0 ? (
        <p className={styles.hint}>No videos are shared with this group.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Uploaded</th>
              </tr>
            </thead>
            <tbody>
              {videos.map((video) => (
                <tr key={video.id}>
                  <td>
                    <Link href={`/videos/${video.id}`}>{video.title}</Link>
                  </td>
                  <td title={video.uploader.email}>
                    {video.uploader.name ?? video.uploader.email}
                  </td>
                  <td
                    className={
                      video.status === 'FAILED' ? styles.error : undefined
                    }
                  >
                    {STATUS_LABELS[video.status]}
                  </td>
                  {/* UTC, so the server and browser render the same text. */}
                  <td>
                    <time dateTime={video.createdAt.toISOString()}>
                      {video.createdAt
                        .toISOString()
                        .slice(0, 16)
                        .replace('T', ' ')}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
