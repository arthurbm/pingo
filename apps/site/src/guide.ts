/**
 * The only place from where the page scrolls by itself. It may take somebody
 * somewhere, but only until they go somewhere themselves: then it stops where
 * it is. Whoever plans a scroll for later asks first whether they have left.
 */

/** A scroll of the page itself is over by then, whatever happened to it. */
const LASTS_MILLIS = 1400;
/** This much scroll by themselves, in screens, is leaving. */
const FAR = 0.2;
/** Keys that scroll a page. In a text they only move the cursor. */
const GOES = /^(?:Arrow(?:Up|Down)|End|Home|Page(?:Up|Down)|Tab| )$/u;

/** How often they went somewhere by themselves. */
let turns = 0;
let isGuiding = false;
let ends: number | undefined;

const over = () => {
  clearTimeout(ends);
  isGuiding = false;
};

/** They have a will of their own, so the page stops where it is. */
const goTheirWay = () => {
  turns += 1;
  if (isGuiding) {
    over();
    // Nothing else ends a smooth scroll that has begun.
    scrollTo({ behavior: "instant", top: scrollY });
  }
};
for (const kind of ["wheel", "touchstart", "touchmove"] as const) {
  addEventListener(kind, goTheirWay, { passive: true });
}
addEventListener("keydown", ({ key, target }) => {
  if (GOES.test(key) && !(target instanceof HTMLTextAreaElement)) {
    goTheirWay();
  }
});
document.addEventListener("scrollend", over);

export const guide = {
  goTheirWay,
  get isOn() {
    return isGuiding;
  },
  /** Runs what scrolls the page for them. */
  run: (scroll: () => void) => {
    over();
    isGuiding = true;
    ends = window.setTimeout(over, LASTS_MILLIS);
    scroll();
  },
  /** Says from now on whether they went somewhere by themselves. */
  watch: () => {
    const before = turns;
    let from = scrollY;
    return () => {
      if (isGuiding) {
        from = scrollY;
      }
      return turns !== before || Math.abs(scrollY - from) > innerHeight * FAR;
    };
  },
};
