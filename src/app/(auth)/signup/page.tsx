import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { signupEnabled } from '@/lib/users';
import { SignupForm } from './_components/SignupForm';
import styles from '../auth.module.css';

export const metadata: Metadata = { title: 'Create account · Framenote' };

export default function SignupPage() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Create an account</h1>
        <Suspense>
          <Signup />
        </Suspense>
      </div>
    </main>
  );
}

async function Signup() {
  // Read SIGNUP_ENABLED per request, not once at build time.
  await connection();
  if (!signupEnabled()) {
    return (
      <p>
        Sign-up is disabled on this server. Ask an administrator for an
        account, or <Link href="/login">sign in</Link>.
      </p>
    );
  }
  return <SignupForm />;
}
