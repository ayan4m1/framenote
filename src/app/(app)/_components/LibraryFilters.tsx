'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faMagnifyingGlass,
  faSpinner
} from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import type { TagSummary } from '@/lib/dal/tags';
import type { LibrarySort } from '@/lib/validation';
import styles from '../library.module.css';

const SEARCH_DEBOUNCE_MS = 300;

const SORT_LABELS: Record<LibrarySort, string> = {
  newest: 'Newest',
  oldest: 'Oldest',
  title: 'Title',
  duration: 'Longest',
  size: 'Largest'
};

const STATUS_LABELS = {
  READY: 'Ready',
  PROCESSING: 'Processing',
  UPLOADING: 'Uploading',
  FAILED: 'Failed'
};

// Search, sort and filters, kept in the URL so views can be linked and
// survive a reload. The server reads them in page.tsx (see libraryQuery).
export function LibraryFilters({ tags }: { tags: TagSummary[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.get('q') ?? '');
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const selectedTags = params.getAll('tag');
  const filtered =
    params.has('q') || params.has('status') || selectedTags.length > 0;
  // Clearing filters keeps the view and sort.
  const cleared = new URLSearchParams();
  for (const key of ['view', 'sort']) {
    const value = params.get(key);
    if (value) {
      cleared.set(key, value);
    }
  }

  function update(mutate: (next: URLSearchParams) => void) {
    const next = new URLSearchParams(params);
    mutate(next);
    const query = next.toString();
    startTransition(() =>
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false
      })
    );
  }

  function setParam(key: string, value: string) {
    update((next) => (value ? next.set(key, value) : next.delete(key)));
  }

  function search(value: string) {
    setQ(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(
      () => setParam('q', value.trim()),
      SEARCH_DEBOUNCE_MS
    );
  }

  function toggleTag(id: string) {
    const next = selectedTags.includes(id)
      ? selectedTags.filter((tag) => tag !== id)
      : [...selectedTags, id];
    update((search) => {
      search.delete('tag');
      for (const tag of next) {
        search.append('tag', tag);
      }
    });
  }

  return (
    <div className={styles.filters}>
      <div className={styles.filterRow}>
        <label className={styles.search}>
          <FontAwesomeIcon
            icon={pending ? faSpinner : faMagnifyingGlass}
            spin={pending}
          />
          <input
            type="search"
            placeholder="Search titles and annotations"
            aria-label="Search videos"
            value={q}
            maxLength={200}
            onChange={(e) => search(e.currentTarget.value)}
          />
        </label>
        <select
          aria-label="Sort by"
          value={params.get('sort') ?? 'newest'}
          onChange={(e) => {
            const sort = e.currentTarget.value;
            setParam('sort', sort === 'newest' ? '' : sort);
          }}
        >
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Status"
          value={params.get('status') ?? ''}
          onChange={(e) => setParam('status', e.currentTarget.value)}
        >
          <option value="">Any status</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {filtered && (
          <Link
            href={cleared.size ? `${pathname}?${cleared}` : pathname}
            className={styles.clear}
            onClick={() => {
              clearTimeout(searchTimer.current);
              setQ('');
            }}
          >
            Clear filters
          </Link>
        )}
      </div>
      {tags.length > 0 && (
        <div className={styles.tagBar} role="group" aria-label="Filter by tag">
          {tags.map((tag) => {
            const id = String(tag.id);
            return (
              <button
                key={tag.id}
                type="button"
                className={styles.tagFilter}
                aria-pressed={selectedTags.includes(id)}
                onClick={() => toggleTag(id)}
              >
                {tag.name} <span>{tag._count.videos}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
