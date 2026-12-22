import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";
import { cue } from "../cue.ts";
import { DOWN, UP } from "../curves.ts";
import type { Point } from "../path.ts";
import { clamp, smooth } from "../path.ts";

const ROLLS_MILLIS = 1300;
/** They let go one after the other, and never in order. */
const DELAYS = [170, 0, 300] as const;
/** He only pushes what is right beside him. */
const REACH = 105;

/**
 * Even the dots let go. They roll over the letters, fall down the side where
 * there is no text, and go to sleep with him.
 */
export const insist = ({ here, isWide, life, page }: Crew): Act => {
  const [scene] = all(page, '[data-scene="insist"]');
  const [word] = scene ? all(scene, ".insist-word") : [];
  if (!(scene && word)) {
    return {};
  }
  const dots = all(scene, ".fallen-dot");
  const stems = all(word, '.letter[data-letter="ı"]');

  const roll = () => {
    const right = page.clientWidth;
    const places = dots.map((dot) => dot.getBoundingClientRect());
    const letters = stems.map((stem) => ({
      box: stem.getBoundingClientRect(),
      em: Number.parseFloat(getComputedStyle(stem).fontSize),
    }));
    return dots.flatMap((dot, index) => {
      const box = places[index];
      const letter = letters[index];
      if (!(box && letter)) {
        return [];
      }
      const { em } = letter;
      // Where the dot of an "i" is, from where this one comes to rest.
      const x = letter.box.left + 0.052 * em - box.left;
      const y = letter.box.top + 0.052 * em - box.top;
      // The other letters are this much lower, and hold it.
      const top = y + 0.092 * em;
      // On a phone the text leaves only the edge of the screen free.
      const side = isWide() ? 0 : right - box.width * 0.5 - box.left;
      const bounce = Math.min(46, -y * 0.12);
      const at = (across: number, down: number) =>
        `translate(${across}px, ${down}px)`;
      return [
        dot.animate(
          [
            { easing: "ease-in", transform: at(x, y) },
            { easing: "ease-in", offset: 0.08, transform: at(x, top) },
            { easing: DOWN, offset: 0.34, transform: at(side, top) },
            { easing: UP, offset: 0.62, transform: at(side, 0) },
            {
              easing: DOWN,
              offset: 0.73,
              transform: at(side * 0.72, -bounce),
            },
            { easing: UP, offset: 0.83, transform: at(side * 0.4, 0) },
            {
              easing: DOWN,
              offset: 0.87,
              transform: at(side * 0.26, -bounce * 0.16),
            },
            { easing: "ease-out", offset: 0.91, transform: at(side * 0.15, 0) },
            { transform: at(0, 0) },
          ],
          {
            delay: DELAYS[index % DELAYS.length] ?? 0,
            duration: ROLLS_MILLIS,
            fill: "backwards",
          }
        ),
      ];
    });
  };
  cue(life, word, roll, { start: "top 62%" });

  const names = all(scene, ".folders li:not(.pusher)");
  const [holder] = all(scene, ".folders");
  let boxes: { left: number; top: number }[] = [];
  let corner = { left: 0, top: 0 };
  const measure = () => {
    const pageTop = page.getBoundingClientRect().top;
    const box = holder?.getBoundingClientRect();
    corner = { left: box?.left ?? 0, top: (box?.top ?? 0) - pageTop };
    boxes = names.map((name) => ({
      left: name.offsetLeft + name.offsetWidth / 2,
      top: name.offsetTop + name.offsetHeight / 2,
    }));
  };
  /** How much a name is in the way of someone at a point, from 0 to 1. */
  const nearness = (index: number, { x, y }: Point, size: number) => {
    const box = boxes[index];
    if (!box) {
      return 0;
    }
    const across = box.left + corner.left - x - size * 0.2;
    const down = box.top + corner.top - (y - size * 0.3);
    return Math.abs(down) < size * 0.4
      ? smooth(clamp(1 - Math.abs(across) / REACH))
      : 0;
  };
  const lay = (name: HTMLElement, index: number, near: number) => {
    const turn = near * (index % 2 === 0 ? 11 : -9);
    name.style.transform = near
      ? `translate(${near * 26}px, ${near * -7}px) rotate(${turn}deg)`
      : "";
    name.style.opacity = near ? `${1 - near * 0.55}` : "";
  };
  let isPushed = false;
  /** He walks through what was tidy, and what is in the way lets him pass. */
  const push = () => {
    const now = here();
    const him =
      now?.landed && now.spot.name === "folders" ? now.spot : undefined;
    if (!(him || isPushed)) {
      return;
    }
    isPushed = him !== undefined;
    const at = him?.at();
    for (const [index, name] of names.entries()) {
      lay(name, index, him && at ? nearness(index, at, him.size) : 0);
    }
  };
  life.onEnd(() => {
    for (const name of names) {
      name.removeAttribute("style");
    }
  });
  return { onLand: push, onMeasure: measure, onScroll: push };
};
