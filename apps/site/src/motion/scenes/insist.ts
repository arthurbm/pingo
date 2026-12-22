import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";
import { cue } from "../cue.ts";
import { clamp, smooth } from "../path.ts";

const DOWN = "cubic-bezier(0.45, 0, 0.9, 0.55)";
const UP = "cubic-bezier(0.1, 0.45, 0.5, 1)";

/** Even the dots let go, roll to where he sleeps, and sleep too. */
export const insist = ({ here, page }: Crew): Act => {
  const [scene] = all(page, '[data-scene="insist"]');
  const [word] = scene ? all(scene, ".insist-word") : [];
  if (!(scene && word)) {
    return {};
  }
  const dots = all(scene, ".fallen-dot");
  const stems = all(word, '.letter[data-letter="ı"]');

  const roll = () =>
    dots.flatMap((dot, index) => {
      const stem = stems[index];
      if (!stem) {
        return [];
      }
      const em = Number.parseFloat(getComputedStyle(stem).fontSize);
      const letter = stem.getBoundingClientRect();
      const size = dot.offsetWidth;
      // Where the dot of an "i" is, from where this one comes to rest.
      const box = dot.getBoundingClientRect();
      const x = letter.left + 0.052 * em - box.left;
      const y = letter.top + 0.052 * em - box.top;
      const at = (across: number, down: number) =>
        `translate(${x * across}px, ${y * down}px)`;
      const bounce = Math.min(0.12, size / Math.max(1, Math.abs(y)));
      return [
        dot.animate(
          [
            { easing: "ease-in-out", transform: at(1, 1) },
            { easing: "ease-in-out", offset: 0.05, transform: at(1.012, 1) },
            {
              easing: DOWN,
              offset: 0.1,
              opacity: 1,
              transform: at(0.99, 1),
            },
            // White on white cannot be read, so it dims behind the text.
            { easing: UP, offset: 0.36, opacity: 0.3, transform: at(0.86, 0) },
            { easing: DOWN, offset: 0.46, transform: at(0.72, bounce) },
            { easing: UP, offset: 0.55, transform: at(0.58, 0) },
            { easing: DOWN, offset: 0.59, transform: at(0.52, bounce * 0.2) },
            {
              easing: "cubic-bezier(0.2, 0.6, 0.3, 1)",
              offset: 0.63,
              opacity: 0.3,
              transform: at(0.46, 0),
            },
            { opacity: 1, transform: at(0, 0) },
          ],
          {
            delay: [420, 0, 760][index % 3] ?? 0,
            duration: 2300,
            fill: "backwards",
          }
        ),
      ];
    });
  const end = cue(word, roll, { start: "top 56%" });

  const names = all(scene, ".folders li:not(.pusher)");
  /** Puts one name out of his way, more as he gets nearer. */
  const lay = (name: HTMLElement, index: number, near: number) => {
    const across = near * (70 + ((index * 31) % 60));
    const down = near * (index % 2 === 0 ? -26 : 26);
    const turn = near * (index % 2 === 0 ? -1 : 1) * (7 + (index % 3) * 4);
    name.style.transform = near
      ? `translate(${across}px, ${down}px) rotate(${turn}deg)`
      : "";
    name.style.opacity = near ? `${1 - near * 0.8}` : "";
  };
  const [pusher] = all(scene, '[data-spot="folders"]');
  let isPushed = false;
  /** He walks through what was tidy, and what was in the way moves. */
  const push = () => {
    const now = here();
    const him =
      now?.landed && now.spot.name === "folders" ? now.spot.at().x : undefined;
    // Behind him it stays as he left it, and before him it is tidy again.
    const wasHere = pusher?.hasAttribute("data-was") ?? false;
    if (him === undefined && (!isPushed || wasHere)) {
      return;
    }
    for (const [index, name] of names.entries()) {
      const middle =
        name.offsetLeft +
        name.offsetWidth / 2 +
        (name.offsetParent?.getBoundingClientRect().left ?? 0);
      const near =
        him === undefined ? 0 : smooth(clamp((him + 120 - middle) / 190));
      lay(name, index, near);
    }
    isPushed = him !== undefined;
  };
  return {
    onLand: push,
    onScroll: push,
    stop: () => {
      end();
      for (const name of names) {
        name.removeAttribute("style");
      }
    },
  };
};
