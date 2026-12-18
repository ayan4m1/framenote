import Link from 'next/link';
import styles from './NotFound.module.css';

// Replaces Next's default 404 UI, which forces its own body background and a
// 100vh height that ignores the surrounding layout.
export function NotFound() {
  return (
    <div className={styles.wrapper}>
      <h1 className={styles.code}>404</h1>
      <p>This page could not be found.</p>
      <Link href="/">Back to your library</Link>
    </div>
  );
}
