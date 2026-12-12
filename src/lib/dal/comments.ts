import 'server-only';
import { prisma } from '@/lib/prisma';
import type { Comment } from '@/features/comments/types';

const replySelect = {
  id: true,
  body: true,
  authorName: true,
  createdAt: true
} as const;

// Top-level comments in timeline order, each with its replies oldest first.
export async function listComments(videoId: string): Promise<Comment[]> {
  const rows = await prisma.videoComment.findMany({
    where: { videoId, parentId: null },
    select: {
      ...replySelect,
      atMs: true,
      resolvedAt: true,
      replies: {
        select: replySelect,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
      }
    },
    orderBy: [{ atMs: 'asc' }, { id: 'asc' }]
  });
  return rows.map(({ resolvedAt, createdAt, replies, ...row }) => ({
    ...row,
    resolved: resolvedAt !== null,
    createdAt: createdAt.toISOString(),
    replies: replies.map((reply) => ({
      ...reply,
      createdAt: reply.createdAt.toISOString()
    }))
  }));
}
