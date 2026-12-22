/**
 * Where the text to read is. Pingo lives among the giant letters, and
 * everything else on the page is for reading, so he keeps off it.
 */
const PLAYTHINGS =
  ".word, .speech, .sr-only, .slips, .others, .folders, [data-fallen] h3, [data-echo], [data-stage]";
const THINGS = ".button, .phone .paper, .screen .paper, .phone button, .view";
/** The empty part of a line, over and under its letters. */
const LEADING = 0.16;
/** How far over its place a name can be seen as it falls, in pixels. */
const FALLS = 34;

export interface Line {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/** Every line of text to read, without the empty part around its letters. */
const linesOf = (page: HTMLElement) => {
  const found: Line[] = [];
  const range = document.createRange();
  const texts = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    if (node.nodeValue?.trim() && !node.parentElement?.closest(PLAYTHINGS)) {
      range.selectNodeContents(node);
      for (const { bottom, height, left, right, top } of [
        ...range.getClientRects(),
      ].filter(({ width }) => width > 2)) {
        const empty = height * LEADING;
        found.push({ bottom: bottom - empty, left, right, top: top + empty });
      }
    }
  }
  return found;
};

const thingsOf = (page: HTMLElement): readonly Line[] =>
  [...page.querySelectorAll(THINGS)]
    .map((thing) => thing.getBoundingClientRect())
    .filter(({ width }) => width > 0);

/** A name falls into its place, so all of its way there belongs to it. */
const namesOf = (page: HTMLElement): readonly Line[] =>
  [...page.querySelectorAll("[data-fallen]")].map((item) => {
    const { left, top } = item.getBoundingClientRect();
    const name = item.querySelector<HTMLElement>("h3");
    const { offsetHeight = 0, offsetWidth = 0 } = name ?? {};
    const start =
      left + Number.parseFloat(getComputedStyle(item).paddingLeft || "0");
    return {
      bottom: top + offsetHeight,
      left: start,
      right: start + offsetWidth,
      top: top - FALLS,
    };
  });

/** Reads every line once for each layout, the first time somebody asks. */
export const makeInk = (page: HTMLElement) => {
  let lines: Line[] | undefined;
  let tallest = 0;

  const read = () => {
    const { top } = page.getBoundingClientRect();
    const found = [...linesOf(page), ...thingsOf(page), ...namesOf(page)].map(
      (line) => ({ ...line, bottom: line.bottom - top, top: line.top - top })
    );
    found.sort((one, other) => one.top - other.top);
    tallest = Math.max(0, ...found.map((line) => line.bottom - line.top));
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
