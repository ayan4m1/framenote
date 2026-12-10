'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { useCallback, useId, useState, type ReactNode } from 'react';
import styles from './Accordion.module.css';

// A heading that slides its content open and closed. Starts closed.
export function Accordion({
  heading,
  headingClassName,
  children
}: {
  heading: ReactNode;
  headingClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const toggleOpen = useCallback(() => setOpen((value) => !value), []);

  return (
    <>
      <h2 className={headingClassName}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={contentId}
          onClick={toggleOpen}
        >
          {heading}
          <FontAwesomeIcon icon={faChevronDown} className={styles.chevron} />
        </button>
      </h2>
      <div
        id={contentId}
        className={styles.content}
        data-open={open || undefined}
        inert={!open}
      >
        <div className={styles.inner}>{children}</div>
      </div>
    </>
  );
}
