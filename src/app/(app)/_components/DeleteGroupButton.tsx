'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner, faTrash } from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/action-result';

// Shared by the group and limit group pages; `noun` names the kind of group
// and `consequence` warns what deleting it does to members.
export function DeleteGroupButton({
  noun,
  consequence,
  action
}: {
  noun: string;
  consequence: string;
  action: () => Promise<ActionResult>;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      {error && <span role="alert">{error}</span>}
      <button
        type="button"
        className="danger"
        disabled={pending}
        onClick={() => {
          if (!confirm(`Delete this ${noun}? ${consequence}`)) {
            return;
          }
          startTransition(async () => {
            // Redirects to the list page on success.
            const result = await action();
            if (!result.ok) {
              setError(result.error);
            }
          });
        }}
      >
        <FontAwesomeIcon icon={pending ? faSpinner : faTrash} spin={pending} />{' '}
        {pending ? 'Deleting…' : `Delete ${noun}`}
      </button>
    </>
  );
}
