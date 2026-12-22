/**
 * Where the text to read is. Pingo lives among the giant letters, and
 * everything else on the page is for reading, so he keeps off it.
 */
const PLAYTHINGS =
  ".word, .speech, .sr-only, .slips, .others, .folders, [data-echo], [data-stage]";
const THINGS = ".button, .phone .paper, .screen .paper, .phone button, .view";
/** The empty part of a line, over and under its letters. */
const LEADING = 0.16;

export interface Line {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/** Reads every line once for each layout, the first time somebody asks. */
export const makeInk = (page: HTMLElement) => {
  let lines: Line[] | undefined;
  let tallest = 0;

  const read = () => {
    const found: Line[] = [];
    const { top: from } = page.getBoundingClientRect();
    const range = document.createRange();
    const texts = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      if (node.nodeValue?.trim() && !node.parentElement?.closest(PLAYTHINGS)) {
        range.selectNodeContents(node);
        for (const box of range.getClientRects()) {
          const empty = box.height * LEADING;
          if (box.width > 2) {
            found.push({
              bottom: box.bottom - from - empty,
              left: box.left,
              right: box.right,
              top: box.top - from + empty,
            });
          }
        }
      }
    }
    for (const thing of page.querySelectorAll(THINGS)) {
      const { bottom, left, right, top, width } = thing.getBoundingClientRect();
      if (width > 0) {
        found.push({ bottom: bottom - from, left, right, top: top - from });
      }
    }
    found.sort((one, other) => one.top - other.top);
    tallest = Math.max(0, ...found.map(({ bottom, top }) => bottom - top));
    return found;
  };

  /** The first line that could reach down to `top`. */
  const firstFrom = (all: readonly Line[], top: number) => {
    let low = 0;
    let high = all.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if ((all[middle]?.top ?? 0) < top - tallest) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    return low;
  };

  return {
    /** The page changed, so the next question reads it again. */
    forget: () => {
      lines = undefined;
    },
    /** How deep a circle goes into the text, in pixels. Zero is clear. */
    under: (x: number, y: number, radius: number) => {
      lines ??= read();
      let deepest = 0;
      for (
        let index = firstFrom(lines, y - radius);
        index < lines.length;
        index += 1
      ) {
        const line = lines[index];
        if (!line || line.top > y + radius) {
          break;
        }
        const across = Math.max(line.left - x, 0, x - line.right);
        const down = Math.max(line.top - y, 0, y - line.bottom);
        deepest = Math.max(deepest, radius - Math.hypot(across, down));
      }
      return deepest;
    },
    /** Reads now, while nobody waits for it. */
    warm: () => {
      lines ??= read();
    },
  };
};

export type Ink = ReturnType<typeof makeInk>;
