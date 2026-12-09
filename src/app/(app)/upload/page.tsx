import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Uploader } from '@/features/upload/Uploader';
import { requireUser } from '@/lib/auth';
import { getUploadLimits } from '@/lib/dal/upload-limits';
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
  const user = await requireUser();
  const { perFile } = await getUploadLimits(user.id);
  return <Uploader maxSize={perFile} />;
}
