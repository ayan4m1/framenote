import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faFilm,
  faPhotoFilm,
  faUpload,
  faUserGroup
} from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { Suspense } from 'react';
import { UserMenu } from '@/components/UserMenu';
import styles from './app.module.css';

export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          <FontAwesomeIcon icon={faFilm} /> Framenote
        </Link>
        <nav className={styles.nav}>
          <Link href="/">
            <FontAwesomeIcon icon={faPhotoFilm} /> Library
          </Link>
          <Link href="/upload">
            <FontAwesomeIcon icon={faUpload} /> Upload
          </Link>
          <Link href="/groups">
            <FontAwesomeIcon icon={faUserGroup} /> Groups
          </Link>
        </nav>
        <Suspense>
          <UserMenu />
        </Suspense>
      </header>
      <main className={styles.main}>{children}</main>
    </>
  );
}
