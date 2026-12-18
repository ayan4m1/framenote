import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { changePassword, updateName } from './actions';
import { PasswordForm } from './_components/PasswordForm';
import { ProfileForm } from './_components/ProfileForm';
import appStyles from '../app.module.css';
import styles from '../manage.module.css';

export const metadata: Metadata = { title: 'Preferences · Framenote' };

export default function PreferencesPage() {
  return (
    <>
      <h1 className={appStyles.heading}>Preferences</h1>
      <Suspense fallback={<p className={styles.hint}>Loading…</p>}>
        <Preferences />
      </Suspense>
    </>
  );
}

async function Preferences() {
  const user = await requireUser();

  return (
    <>
      <section className={styles.section}>
        <h2>Profile</h2>
        <ProfileForm
          user={{ email: user.email, name: user.name }}
          save={updateName}
        />
      </section>

      <section className={styles.section}>
        <h2>Password</h2>
        <PasswordForm save={changePassword} />
      </section>
    </>
  );
}
