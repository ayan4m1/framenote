import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { logout } from '@/app/(auth)/login/actions';
import { getCurrentUser } from '@/lib/auth';
import { AdminMenu } from './AdminMenu';
import styles from './UserMenu.module.css';

export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return null;
  }

  return (
    <div className={styles.menu}>
      {user.role === 'ADMIN' && <AdminMenu />}
      <form action={logout} className={styles.menu}>
        <Link href="/preferences" className={styles.name} title="Preferences">
          {user.name ?? user.email}
        </Link>
        <button type="submit">
          <FontAwesomeIcon icon={faRightFromBracket} /> Sign out
        </button>
      </form>
    </div>
  );
}
