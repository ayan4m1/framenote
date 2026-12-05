import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Uploader } from '@/features/upload/Uploader';
import { maxUploadSize } from '@/lib/uploads';
import styles from '../app.module.css';

export const metadata: Metadata = { title: 'Upload · Framenote' };

export default function UploadPage() {
  return (
    <>
      <h1 className={styles.heading}>Upload</h1>
      <Suspense>
        <ConfiguredUploader />
      </Suspense>
    </>
  );
}

async function ConfiguredUploader() {
  // Read MAX_UPLOAD_SIZE per request, not once at build time.
  await connection();
  return <Uploader maxSize={maxUploadSize()} />;
}
