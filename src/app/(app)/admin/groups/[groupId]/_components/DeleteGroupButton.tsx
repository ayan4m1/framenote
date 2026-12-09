'use client';

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner, faTrash } from '@fortawesome/free-solid-svg-icons';
import { useState, useTransition } from 'react';
import type { ActionResult } from '@/lib/action-result';

export function DeleteGroupButton({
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
          if (
            !confirm(
              'Delete this group? Its members may be unable to upload videos as a result!'
            )
          )
            return;
          startTransition(async () => {
            // Redirects to the group list on success.
            const result = await action();
            if (!result.ok) setError(result.error);
          });
        }}
      >
        <FontAwesomeIcon icon={pending ? faSpinner : faTrash} spin={pending} />{' '}
        {pending ? 'Deleting…' : 'Delete group'}
      </button>
    </>
  );
}
