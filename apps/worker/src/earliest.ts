/** The first of these moments, or `undefined` without any. */
export const earliest = (moments: readonly number[]): number | undefined =>
  moments.length === 0 ? undefined : Math.min(...moments);
