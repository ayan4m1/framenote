'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFloppyDisk, faPlus } from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition, type FormEvent } from 'react';
import type { ActionResult } from '@/lib/action-result';
import { formatBytes } from '@/lib/uploads';
import type { LimitGroupInput } from '@/lib/validation';
import styles from '../../../manage.module.css';

const MB = 1000 ** 2;

// Blank fields mean "use the application default".
const toMb = (bytes: number | null) =>
  bytes === null ? '' : String(Number((bytes / MB).toFixed(2)));
const fromMb = (value: FormDataEntryValue | null) =>
  typeof value === 'string' && value.trim() ? Number(value) : null;

export function LimitGroupForm({
  group,
  defaults,
  save
}: {
  // Omitted when creating a group.
  group?: {
    name: string;
    maxUploadSize: number | null;
    maxTotalUploadSize: number | null;
  };
  // cap is tusd's hard limit, the most a per-file limit can be.
  defaults: { perFile: number; total: number; cap: number };
  save: (input: LimitGroupInput) => Promise<ActionResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaved(false);
    startTransition(async () => {
      const result = await save({
        name: String(data.get('name') ?? ''),
        maxUploadSizeMb: fromMb(data.get('maxUploadSizeMb')),
        maxTotalUploadSizeMb: fromMb(data.get('maxTotalUploadSizeMb'))
      });
      setError(result.ok ? null : result.error);
      if (!result.ok) {
        return;
      }
      if (group) {
        setSaved(true);
      } else {
        form.reset();
      }
    });
  }

  return (
    <form onSubmit={submit} className={styles.form}>
      <div className={styles.fields}>
        <label className={styles.field}>
          <span>Name</span>
          <input
            name="name"
            defaultValue={group?.name}
            maxLength={100}
            required
          />
        </label>
        <label className={styles.field}>
          <span>Per-file limit (MB)</span>
          <input
            name="maxUploadSizeMb"
            type="number"
            min="0"
            max={Math.floor((defaults.cap / MB) * 100) / 100}
            step="any"
            defaultValue={toMb(group?.maxUploadSize ?? null)}
            placeholder={`Default: ${formatBytes(defaults.perFile)}`}
          />
        </label>
        <label className={styles.field}>
          <span>Total storage limit (MB)</span>
          <input
            name="maxTotalUploadSizeMb"
            type="number"
            min="0"
            step="any"
            defaultValue={toMb(group?.maxTotalUploadSize ?? null)}
            placeholder={`Default: ${formatBytes(defaults.total)}`}
          />
        </label>
      </div>
      <p className={styles.hint}>
        Leave a limit blank to use the default. Members of several limit groups
        get the largest limit among them. The per-file limit can’t exceed the
        server’s {formatBytes(defaults.cap)} upload cap.
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className="primary" disabled={pending}>
          <FontAwesomeIcon icon={group ? faFloppyDisk : faPlus} />{' '}
          {group ? 'Save' : 'Create limit group'}
        </button>
        {saved && !pending && <span className={styles.hint}>Saved</span>}
      </div>
    </form>
  );
}
