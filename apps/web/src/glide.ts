import { calm, curveOf, millisOf } from "#motion";

/**
 * How an element is moved from where it was to where the page now puts it. The
 * page changes at once and only the picture travels, so nothing waits for it,
 * and a second change halfway goes on from the place on screen.
 */

interface Offset {
  readonly opacity: number;
  readonly x: number;
  readonly y: number;
}

const running = new WeakMap<Element, Animation>();

/** How far from its place an element is drawn right now. */
export const offsetOf = (element: Element): Offset => {
  if (running.get(element)?.playState !== "running") {
    return { opacity: 1, x: 0, y: 0 };
  }
  const { opacity, transform } = getComputedStyle(element);
  const { m41, m42 } = new DOMMatrix(transform);
  return { opacity: Number(opacity), x: m41, y: m42 };
};

/** Draws `element` at this offset and lets it go to its place. */
export const glide = (element: Element, { opacity, x, y }: Offset) => {
  const before = running.get(element);
  if (calm.matches || (x === 0 && y === 0 && opacity === 1)) {
    before?.cancel();
    return;
  }
  const animation = element.animate(
    [
      { opacity, transform: `translate(${x}px, ${y}px)` },
      { opacity: 1, transform: "none" },
    ],
    { duration: millisOf("move"), easing: curveOf("out") }
  );
  running.set(element, animation);
  before?.cancel();
};
