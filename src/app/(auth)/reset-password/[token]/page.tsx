import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { isPasswordResetTokenValid } from '@/lib/password-reset';
import { ResetPasswordForm } from './_components/ResetPasswordForm';
import styles from '../../auth.module.css';

export const metadata: Metadata = {
  title: 'Set a new password · Framenote',
  robots: { index: false },
  // Keeps the token in this URL out of Referer headers.
  referrer: 'no-referrer'
};

export default function ResetPasswordPage({
  params
}: PageProps<'/reset-password/[token]'>) {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Set a new password</h1>
        <Suspense>
          <ResetPassword params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function ResetPassword({
  params
}: {
  params: PageProps<'/reset-password/[token]'>['params'];
}) {
  const { token } = await params;
  if (!(await isPasswordResetTokenValid(token))) {
    return (
      <>
        <p>This reset link is invalid or has expired.</p>
        <p className={styles.switch}>
          <Link href="/forgot-password">Request a new link</Link>
        </p>
      </>
    );
  }
  return <ResetPasswordForm token={token} />;
}
