import Link from 'next/link';
import styles from './video.module.css';

export default function VideoNotFound() {
  return (
    <div className={styles.message}>
      <h1>Video not found</h1>
      <p>
        It may have been deleted. <Link href="/">Back to your library</Link>
      </p>
    </div>
  );
}
