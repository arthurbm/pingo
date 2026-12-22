/** This long without another one, the next is the first of a new burst. */
const QUIET_MILLIS = 2500;

/** Tells the first of several things that happen in a row. */
export const firstOfBurst = (quiet = QUIET_MILLIS) => {
  let last = Number.NEGATIVE_INFINITY;
  return (now: number) => {
    const isFirst = now - last >= quiet;
    last = now;
    return isFirst;
  };
};
