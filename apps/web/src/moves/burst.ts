/** Until the last movement has ended, and a little more. */
const SETTLED_MILLIS = 320;
/** This long without one, the next is another burst. */
const QUIET_MILLIS = 2500;

/**
 * Answers several things in a row with one reaction, once all of them are over.
 * Pingo draws in the page, and the page would work out every card again for each
 * of his frames while they move.
 */
export const afterBurst = <Reaction>(play: (reaction: Reaction) => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = Number.NEGATIVE_INFINITY;
  return (reaction: Reaction, repeats = false) => {
    clearTimeout(timer);
    const isKnown = !repeats && performance.now() - last < QUIET_MILLIS;
    last = performance.now();
    if (!isKnown || timer !== undefined) {
      timer = setTimeout(() => {
        timer = undefined;
        play(reaction);
      }, SETTLED_MILLIS);
    }
  };
};
