import { all } from "./act.ts";
import type { Life } from "./life.ts";
import type { Point } from "./path.ts";

const AGAIN_MILLIS = 260;
const SOFT = ".letter, .echo-word, .fallen h3, .folders li:not(.pusher)";
const DOTS = ".fallen-dot, .loose-dot";
const SPRING =
  "linear(0, 0.35 8%, 0.9 18%, 1.12 26%, 1.06 34%, 0.97 46%, 0.99 60%, 1)";

/** Letters give way when something touches them, and dots wake up. */
export const makeSoft = (life: Life, page: HTMLElement) => {
  const touchedAt = new WeakMap<Element, number>();

  /** `push` is where the hand was going, in pixels. */
  const touch = (node: HTMLElement, push: Point) => {
    const now = performance.now();
    if (now - (touchedAt.get(node) ?? 0) < AGAIN_MILLIS) {
      return;
    }
    touchedAt.set(node, now);
    const size = node.offsetHeight;
    const length = Math.hypot(push.x, push.y) || 1;
    const far = size * 0.045;
    const x = (push.x / length) * far;
    const y = (push.y / length) * far;
    const turn = (push.x / length) * 3.2;
    const gives = node.animate(
      [
        { transform: "translate(0, 0) rotate(0deg)" },
        {
          easing: SPRING,
          offset: 0.14,
          transform: `translate(${x}px, ${y}px) rotate(${turn}deg)`,
        },
        { transform: "translate(0, 0) rotate(0deg)" },
      ],
      { composite: "add", duration: 820, easing: "ease-out" }
    );
    life.runs(gives);
  };

  /** A dot opens its eyes, jumps, and goes back to sleep. */
  const wake = (dot: HTMLElement) => {
    if (dot.dataset.awake !== undefined) {
      return;
    }
    dot.dataset.awake = "";
    const size = dot.offsetHeight;
    const jump = life.runs(
      dot.animate(
        [
          { transform: "none" },
          { offset: 0.1, transform: "scale(1.16, 0.8)" },
          {
            easing: "ease-in",
            offset: 0.32,
            transform: `translateY(${-size * 0.9}px) scale(0.94, 1.08)`,
          },
          { offset: 0.52, transform: "scale(1.18, 0.78)" },
          { offset: 0.66, transform: "scale(0.97, 1.05)" },
          { transform: "none" },
        ],
        { composite: "add", duration: 760, easing: "ease-out" }
      )
    );
    jump.onfinish = () => {
      life.later(1400, () => dot.removeAttribute("data-awake"));
    };
  };

  let last: Point = { x: 0, y: 0 };
  const onMove = (event: PointerEvent) => {
    const push = { x: event.clientX - last.x, y: event.clientY - last.y };
    last = { x: event.clientX, y: event.clientY };
    if (!(event.isTrusted && event.target instanceof Element)) {
      return;
    }
    const dot = event.target.closest<HTMLElement>(DOTS);
    if (dot) {
      wake(dot);
      return;
    }
    const node = event.target.closest<HTMLElement>(SOFT);
    if (node) {
      // A tap comes from above.
      touch(node, event.type === "pointerdown" ? { x: 0, y: 1 } : push);
    }
  };
  life.on(page, "pointerover", onMove, { passive: true });
  life.on(page, "pointerdown", onMove, { passive: true });
  life.onEnd(() => {
    for (const dot of all(page, "[data-awake]")) {
      dot.removeAttribute("data-awake");
    }
  });

  return {
    /** Something as large as him goes through, at a point of the screen. */
    brush: ({ x, y }: Point, push: Point) => {
      const node = document
        .elementsFromPoint(x, y)
        .find((element) => element.closest(SOFT) || element.matches(DOTS));
      const dot = node?.closest<HTMLElement>(DOTS);
      const soft = node?.closest<HTMLElement>(SOFT);
      if (dot) {
        wake(dot);
      } else if (soft) {
        touch(soft, push);
      }
    },
  };
};
