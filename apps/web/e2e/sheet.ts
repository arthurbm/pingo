import type { Locator } from "@playwright/test";

/**
 * The sheet, once it stopped where it opens. Playwright presses where a button
 * was when it looked, so on a slow computer it misses one that still moves.
 */
export const atRest = async (sheet: Locator) => {
  await sheet.evaluate(async (node) => {
    // It starts to move one frame after it is drawn.
    while (node.matches("[data-starting-style]")) {
      // biome-ignore lint/performance/noAwaitInLoops: one frame at a time.
      await new Promise(requestAnimationFrame);
    }
    await Promise.allSettled(
      node.getAnimations().map(({ finished }) => finished)
    );
  });
  return sheet;
};
