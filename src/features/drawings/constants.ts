// Largest drawing PNG accepted, in bytes and pixels per side. The canvas is
// capped to MAX_DRAWING_SIDE, so only hand-made requests hit either.
export const MAX_DRAWING_BYTES =
  Number(process.env.MAX_DRAWING_BYTES) || 4_000_000;
export const MAX_DRAWING_SIDE = Number(process.env.MAX_DRAWING_SIDE) || 2048;
