'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner, faTrash } from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/action-result';

export function DeleteVideoButton({
  action
}: {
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
          if (!confirm('Delete this video and all of its annotations?')) {
            return;
          }
          startTransition(async () => {
            // Redirects to the library on success.
            const result = await action();
            if (!result.ok) {
              setError(result.error);
            }
          });
        }}
      >
        <FontAwesomeIcon icon={pending ? faSpinner : faTrash} spin={pending} />{' '}
        {pending ? 'Deleting…' : 'Delete video'}
      </button>
    </>
  );
}
