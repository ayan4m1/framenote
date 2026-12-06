import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons';
import { logout } from '@/app/(auth)/login/actions';
import { getCurrentUser } from '@/lib/auth';
import styles from './UserMenu.module.css';

export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;

  return (
    <form action={logout} className={styles.menu}>
      <span className={styles.name}>{user.name ?? user.email}</span>
      <button type="submit">
        <FontAwesomeIcon icon={faRightFromBracket} /> Sign out
      </button>
    </form>
  );
}
