export type CommentReply = {
  id: number;
  body: string;
  authorName: string;
  // ISO string, so it survives the server/client boundary.
  createdAt: string;
  // Set on optimistic entries that haven't been saved yet.
  pending?: boolean;
};

export type Comment = CommentReply & {
  atMs: number;
  resolved: boolean;
  replies: CommentReply[];
};
