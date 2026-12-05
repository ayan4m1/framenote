'use client';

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
          if (!confirm('Delete this video and all of its annotations?')) return;
          startTransition(async () => {
            // Redirects to the library on success.
            const result = await action();
            if (!result.ok) setError(result.error);
          });
        }}
      >
        {pending ? 'Deleting…' : 'Delete video'}
      </button>
    </>
  );
}
