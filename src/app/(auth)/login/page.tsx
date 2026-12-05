import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from './_components/LoginForm';
import styles from '../auth.module.css';

export const metadata: Metadata = { title: 'Sign in · Framenote' };

export default function LoginPage() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Sign in to Framenote</h1>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
