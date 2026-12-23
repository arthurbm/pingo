/**
 * What the person used last. What the keyboard asks for shows at once, so a
 * movement asks here first.
 */
let isPointer = false;

addEventListener(
  "keydown",
  () => {
    isPointer = false;
  },
  { capture: true, passive: true }
);
addEventListener(
  "pointerdown",
  () => {
    isPointer = true;
  },
  { capture: true, passive: true }
);

export const usedPointer = () => isPointer;
