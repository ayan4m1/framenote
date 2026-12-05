import styles from './share.module.css';

export default function ShareNotFound() {
  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Link unavailable</h1>
      <p>This share link has expired, been revoked, or never existed.</p>
    </main>
  );
}
