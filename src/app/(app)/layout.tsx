import Link from 'next/link';
import { Suspense } from 'react';
import { UserMenu } from '@/components/UserMenu';
import styles from './app.module.css';

export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          Framenote
        </Link>
        <nav className={styles.nav}>
          <Link href="/">Library</Link>
          <Link href="/upload">Upload</Link>
        </nav>
        <Suspense>
          <UserMenu />
        </Suspense>
      </header>
      <main className={styles.main}>{children}</main>
    </>
  );
}
