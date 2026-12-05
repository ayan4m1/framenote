import type { Metadata } from 'next';
import { Uploader } from '@/features/upload/Uploader';
import styles from '../app.module.css';

export const metadata: Metadata = { title: 'Upload · Framenote' };

export default function UploadPage() {
  return (
    <>
      <h1 className={styles.heading}>Upload</h1>
      <Uploader />
    </>
  );
}
