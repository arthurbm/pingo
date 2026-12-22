/** Where this browser remembers that its visitor stopped the motion. */
export const MOTION_KEY = "pingo-motion";
export const PAUSED = "paused";

/**
 * Runs in the head, before anything is painted, so that the scenes made only
 * for motion are there from the start or never. Without a script, with less
 * motion or after a pause, the page is the still one.
 */
export const START_MOVING = `{
  let paused = false;
  try {
    paused = localStorage.getItem("${MOTION_KEY}") === "${PAUSED}";
  } catch {}
  if (matchMedia("(prefers-reduced-motion: no-preference)").matches) {
    document.documentElement.classList.add("may-move", ...(paused ? [] : ["moves"]));
  }
}`;
