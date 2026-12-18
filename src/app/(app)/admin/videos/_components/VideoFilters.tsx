'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faMagnifyingGlass,
  faSpinner,
  faUser
} from '@fortawesome/free-solid-svg-icons';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import type { VideoStatus } from '@/generated/prisma/enums';
import styles from '../../../manage.module.css';

const SEARCH_DEBOUNCE_MS = 300;

const STATUS_LABELS: Record<Exclude<VideoStatus, 'UPLOADING'>, string> = {
  READY: 'Ready',
  PROCESSING: 'Processing',
  FAILED: 'Failed'
};

type FilterKey = 'q' | 'owner' | 'status';

// Name, owner and status filters, kept in the URL so the server can filter
// and paginate (see adminVideoQuery). Changing a filter returns to the first
// page.
export function VideoFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [values, setValues] = useState<Record<FilterKey, string>>({
    q: params.get('q') ?? '',
    owner: params.get('owner') ?? '',
    status: params.get('status') ?? ''
  });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function apply(nextValues: Record<FilterKey, string>) {
    const next = new URLSearchParams();
    for (const [name, text] of Object.entries(nextValues)) {
      if (text.trim()) {
        next.set(name, text.trim());
      }
    }
    const query = next.toString();
    startTransition(() =>
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false
      })
    );
  }

  // Text filters wait for a pause in typing; the status filter applies at
  // once, along with any text still waiting.
  function change(key: FilterKey, value: string, debounce = true) {
    const nextValues = { ...values, [key]: value };
    setValues(nextValues);
    clearTimeout(timer.current);
    if (debounce) {
      timer.current = setTimeout(() => apply(nextValues), SEARCH_DEBOUNCE_MS);
    } else {
      apply(nextValues);
    }
  }

  return (
    <div className={styles.inline}>
      <label className={styles.search}>
        <FontAwesomeIcon
          icon={pending ? faSpinner : faMagnifyingGlass}
          spin={pending}
        />
        <input
          type="search"
          value={values.q}
          maxLength={200}
          onChange={(event) => change('q', event.target.value)}
          placeholder="Filter by name"
          aria-label="Filter videos by name"
        />
      </label>
      <label className={styles.search}>
        <FontAwesomeIcon icon={faUser} />
        <input
          type="search"
          value={values.owner}
          maxLength={200}
          onChange={(event) => change('owner', event.target.value)}
          placeholder="Filter by owner"
          aria-label="Filter videos by owner name or email"
        />
      </label>
      <select
        aria-label="Filter videos by status"
        value={values.status}
        onChange={(event) => change('status', event.target.value, false)}
      >
        <option value="">Any status</option>
        {Object.entries(STATUS_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}
