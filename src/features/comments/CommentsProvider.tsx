'use client';

import {
  createContext,
  use,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
  type RefObject
} from 'react';
import type { ActionResult } from '@/lib/action-result';
import type { CommentInput } from '@/lib/validation';
import type { Comment } from './types';

// Server actions bound to one video (editors) or one share link (guests).
// Guests pass their name as the last argument; editors' actions ignore it.
// Without setResolved and remove, the viewer is a guest.
export type CommentActions = {
  create(input: CommentInput, name?: string): Promise<ActionResult>;
  reply(parentId: number, body: string, name?: string): Promise<ActionResult>;
  setResolved?(id: number, resolved: boolean): Promise<ActionResult>;
  remove?(id: number): Promise<ActionResult>;
};

type Change =
  | { type: 'add'; comment: Comment }
  | { type: 'reply'; parentId: number; reply: Comment['replies'][number] }
  | { type: 'resolve'; id: number; resolved: boolean }
  | { type: 'remove'; id: number };

function applyChange(comments: Comment[], change: Change) {
  switch (change.type) {
    case 'add':
      return [...comments, change.comment].sort((a, b) => a.atMs - b.atMs);
    case 'reply':
      return comments.map((c) =>
        c.id === change.parentId
          ? { ...c, replies: [...c.replies, change.reply] }
          : c
      );
    case 'resolve':
      return comments.map((c) =>
        c.id === change.id
          ? { ...c, resolved: change.resolved, pending: true }
          : c
      );
    case 'remove':
      return comments
        .filter((c) => c.id !== change.id)
        .map((c) => ({
          ...c,
          replies: c.replies.filter((r) => r.id !== change.id)
        }));
  }
}

type CommentsContextValue = {
  comments: Comment[];
  // Editors can resolve and delete; guests sign comments with a name.
  canModerate: boolean;
  // Present when the viewer can post at all.
  canPost: boolean;
  // Guests type a name in the composer, which replies also use.
  askName: boolean;
  nameRef: RefObject<HTMLInputElement | null>;
  nameError: boolean;
  clearNameError(): void;
  // The guest's name; undefined for editors, or null (with the name field
  // flagged and focused) when a guest hasn't entered one.
  getName(): string | null | undefined;
  error: string | null;
  // The new-comment field, so a shortcut can focus it.
  composerRef: RefObject<HTMLTextAreaElement | null>;
  create(input: CommentInput, name?: string): void;
  reply(parentId: number, body: string, name?: string): void;
  setResolved(id: number, resolved: boolean): void;
  remove(id: number): void;
};

const CommentsContext = createContext<CommentsContextValue | null>(null);

export function CommentsProvider({
  comments: saved,
  actions,
  children
}: {
  comments: Comment[];
  actions?: CommentActions;
  children: ReactNode;
}) {
  // Server actions call refresh(), so `saved` updates once each write lands
  // and the optimistic copy falls back to it.
  const [comments, change] = useOptimistic(saved, applyChange);
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [nameError, setNameError] = useState(false);
  const canModerate = !!actions?.setResolved && !!actions.remove;
  const askName = !!actions && !canModerate;

  const run = (optimistic: Change, write: () => Promise<ActionResult>) => {
    setError(null);
    startTransition(async () => {
      change(optimistic);
      const result = await write();
      if (!result.ok) {
        setError(result.error);
      }
    });
  };

  // Optimistic entries show the guest's name, or "You" for editors.
  const draft = (body: string, name?: string) => ({
    id: -Date.now(),
    body,
    authorName: name || 'You',
    createdAt: new Date().toISOString(),
    pending: true
  });

  const value: CommentsContextValue = {
    comments,
    canModerate,
    canPost: !!actions,
    askName,
    nameRef,
    nameError,
    clearNameError: () => setNameError(false),
    getName: () => {
      if (!askName) {
        return undefined;
      }
      const name = nameRef.current?.value.trim() ?? '';
      if (!name) {
        setNameError(true);
        nameRef.current?.focus();
        return null;
      }
      return name;
    },
    error,
    composerRef,
    create: (input, name) => {
      if (!actions) {
        return;
      }
      run(
        {
          type: 'add',
          comment: {
            ...draft(input.body, name),
            atMs: input.atMs,
            resolved: false,
            replies: []
          }
        },
        () => actions.create(input, name)
      );
    },
    reply: (parentId, body, name) => {
      if (!actions) {
        return;
      }
      run({ type: 'reply', parentId, reply: draft(body, name) }, () =>
        actions.reply(parentId, body, name)
      );
    },
    setResolved: (id, resolved) => {
      if (!actions?.setResolved) {
        return;
      }
      const write = actions.setResolved;
      run({ type: 'resolve', id, resolved }, () => write(id, resolved));
    },
    remove: (id) => {
      if (!actions?.remove) {
        return;
      }
      const write = actions.remove;
      run({ type: 'remove', id }, () => write(id));
    }
  };

  return <CommentsContext value={value}>{children}</CommentsContext>;
}

export function useComments() {
  const value = use(CommentsContext);
  if (!value) {
    throw new Error('useComments must be used within CommentsProvider');
  }
  return value;
}

// For player chrome shared with workspaces that don't show comments.
export function useOptionalComments() {
  return use(CommentsContext);
}
