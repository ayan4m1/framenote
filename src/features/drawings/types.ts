export type Drawing = {
  id: number;
  startMs: number;
  endMs: number | null;
  // Hex #rrggbb; the PNG's ink is all this color.
  color: string;
  // Served from /media, or a blob: URL on optimistic entries.
  url: string;
  // Set on optimistic entries that haven't been saved yet.
  pending?: boolean;
};
