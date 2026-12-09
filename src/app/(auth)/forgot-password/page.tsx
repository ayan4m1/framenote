import type { Metadata } from 'next';
import { ForgotPasswordForm } from './_components/ForgotPasswordForm';
import styles from '../auth.module.css';

export const metadata: Metadata = { title: 'Reset password · Framenote' };

export default function ForgotPasswordPage() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Reset your password</h1>
        <ForgotPasswordForm />
      </div>
    </main>
  );
}
