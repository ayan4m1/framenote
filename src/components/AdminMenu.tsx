'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChevronDown,
  faPhotoFilm,
  faUser,
  faUserGroup,
  faUsers,
  faUserShield
} from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import styles from './AdminMenu.module.css';

// Dropdown of admin pages. Closes on picking an item, outside click, or Escape.
export function AdminMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const close = useCallback(() => setOpen(false), []);
  const toggleOpen = useCallback(() => setOpen((value) => !value), []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={toggleOpen}
      >
        <FontAwesomeIcon icon={faUserShield} /> Admin
        <FontAwesomeIcon icon={faChevronDown} className={styles.chevron} />
      </button>
      <div id={menuId} className={styles.menu} hidden={!open}>
        <Link href="/admin/groups" onClick={close}>
          <FontAwesomeIcon icon={faUserGroup} /> Groups
        </Link>
        <Link href="/admin/limit-groups" onClick={close}>
          <FontAwesomeIcon icon={faUsers} /> Limit Groups
        </Link>
        <Link href="/admin/users" onClick={close}>
          <FontAwesomeIcon icon={faUser} /> Users
        </Link>
        <Link href="/admin/videos" onClick={close}>
          <FontAwesomeIcon icon={faPhotoFilm} /> Videos
        </Link>
      </div>
    </div>
  );
}
