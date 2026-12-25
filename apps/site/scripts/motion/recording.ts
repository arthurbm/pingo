import type { Page } from "@playwright/test";

/** What one frame of the page showed. */
export interface Frame {
  /** Milliseconds since the recording began. */
  readonly at: number;
  /** The text or button under Pingo, or nothing. */
  readonly covers: string;
  /** How far he reaches over it, from 0 to 1 of his own size. */
  readonly depth: number;
  readonly inView: boolean;
  /** The spot where he stands. Empty while he flies. */
  readonly standsOn: string;
}

/** Words that move with the scene, or that only decorate. He may touch them. */
const NOT_READ =
  ".word, .speech, .slips, .others, .folders, .kept, .top, .sr-only, .skip, .on-the-line, .off-word, [data-echo], [data-stage]";

/** Runs in the page. The text is measured once, so it has to be at rest. */
const recordHere = (notRead: string) => {
  interface Area {
    bottom: number;
    left: number;
    right: number;
    text: string;
    top: number;
  }
  const areas: Area[] = [];
  const add = (box: DOMRect, text: string) => {
    if (box.width > 2) {
      // Letters are lower than the line that holds them.
      const air = box.height * 0.18;
      areas.push({
        bottom: box.bottom + scrollY - air,
        left: box.left,
        right: box.right,
        text,
        top: box.top + scrollY + air,
      });
    }
  };
  const main = document.querySelector("main") ?? document.body;
  const texts = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const text = node.textContent?.trim().replaceAll(/\s+/gu, " ") ?? "";
    if (text !== "" && !node.parentElement?.closest(notRead)) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const box of range.getClientRects()) {
        add(box, text.slice(0, 30));
      }
    }
  }
  for (const button of main.querySelectorAll(".button, .phone button")) {
    add(button.getBoundingClientRect(), "a button");
  }

  const pingo = document.querySelector("[data-stage] [data-part=actor]");
  const frames: Frame[] = [];
  const start = performance.now();
  let isOver = false;
  const look = () => {
    if (isOver || !pingo) {
      return;
    }
    const box = pingo.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    // He is a drop: a circle a little smaller than his box is what covers.
    const radius = box.width * 0.36;
    let covers = "";
    let reach = 0;
    for (const { bottom, left, right, text, top } of areas) {
      const aside = Math.max(left - x, 0, x - right);
      const above = Math.max(top - y - scrollY, 0, y + scrollY - bottom);
      const over = radius - Math.hypot(aside, above);
      if (over > reach) {
        covers = text;
        reach = over;
      }
    }
    const spot = [
      ...document.querySelectorAll<HTMLElement>("[data-here]"),
    ].find((node) => node.getClientRects().length > 0);
    frames.push({
      at: performance.now() - start,
      covers,
      depth: reach / (box.width || 1),
      inView: box.bottom > 0 && box.top < innerHeight,
      standsOn: spot?.dataset.spot ?? "",
    });
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
  return {
    stop: () => {
      isOver = true;
      return frames;
    },
  };
};

/** Watches Pingo until the answer is called, which gives every frame. */
export const record = async (page: Page) => {
  const recorder = await page.evaluateHandle(recordHere, NOT_READ);
  return () => recorder.evaluate(({ stop }) => stop());
};

/** Scrolls at one speed, in screens a second, like a calm reader. */
export const scrollThrough = (page: Page, speed: number) =>
  page.evaluate(
    (screens) =>
      new Promise<void>((done) => {
        const from = scrollY;
        const start = performance.now();
        const move = () => {
          const end = document.documentElement.scrollHeight - innerHeight;
          const seconds = (performance.now() - start) / 1000;
          const to = Math.min(end, from + seconds * screens * innerHeight);
          scrollTo({ behavior: "instant", top: to });
          if (to < end) {
            requestAnimationFrame(move);
          } else {
            done();
          }
        };
        move();
      }),
    speed
  );

const PERCENT = 100;
/** Two frames of a screen that draws sixty a second. */
const LATE_MS = 34;
/** Less than this is his edge, which nobody notices. */
const TOUCHES = 0.06;

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** The recording in the few numbers that say where to look. */
export const summaryOf = (frames: readonly Frame[]) => {
  const covered = new Map<string, number>();
  let away = 0;
  let longestAway = 0;
  let late = 0;
  let standing = 0;
  for (const [index, frame] of frames.entries()) {
    const took = frame.at - (frames[index - 1]?.at ?? 0);
    late += took > LATE_MS ? 1 : 0;
    away = frame.inView ? 0 : away + took;
    longestAway = Math.max(longestAway, away);
    standing += frame.standsOn === "" ? 0 : took;
    if (frame.depth > TOUCHES) {
      covered.set(frame.covers, (covered.get(frame.covers) ?? 0) + took);
    }
  }
  const total = frames.at(-1)?.at ?? 0;
  const worst = [...covered].sort(([, one], [, other]) => other - one);
  const overText = worst.reduce((sum, [, ms]) => sum + ms, 0);
  return [
    `recorded          ${seconds(total)}`,
    `on his feet       ${Math.round((PERCENT * standing) / (total || 1))}%`,
    `longest away      ${seconds(longestAway)}`,
    `over text         ${seconds(overText)}`,
    ...worst.slice(0, 5).map(([text, ms]) => `  ${seconds(ms)}  ${text}`),
    `late frames       ${late} of ${frames.length}`,
  ].join("\n");
};
