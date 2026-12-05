export type PausePoint = {
  id: number;
  atMs: number;
  // Set on optimistic entries that haven't been saved yet.
  pending?: boolean;
};
