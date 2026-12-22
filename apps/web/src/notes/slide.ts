import { calm } from "#motion";

/**
 * Whether the next change of screen may slide. A **Note** slides over the phone's
 * list and back, unless the search opened it, or the browser already moved the
 * page itself, as Safari does under a finger that goes back.
 */
let isPlain = false;
let isMoved = false;

addEventListener(
  "popstate",
  ({ hasUAVisualTransition }) => {
    isMoved = hasUAVisualTransition;
  },
  { capture: true }
);

/** Longer than any navigation inside the app. */
const SOON_MILLIS = 500;

/** The screen that is about to change does it at once. */
export const appearAtOnce = () => {
  isPlain = true;
  // It may be on screen already, and then this must not reach a later one.
  setTimeout(() => {
    isPlain = false;
  }, SOON_MILLIS);
};

/** Asked once for each change of screen. */
export const mayTakeSlide = () => {
  const may = !(isPlain || isMoved || calm.matches);
  isPlain = false;
  isMoved = false;
  return may;
};
