import { gsap } from "gsap";
import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";
import { cue, drop, timeOf } from "../cue.ts";

/** A name falls out of the space over it, this much of it, in pixels. */
const SPACE = { narrow: 34, wide: 44 };
/** He sees it coming, and jumps this long before it hits. */
const SEES_MILLIS = 100;
/** The word falls through this much of what is free above it. */
const FREE = 0.8;
/** The letter he will stand on is there first. */
const LETTERS = [
  { delay: 70, turn: -20 },
  { delay: 150, turn: 16 },
  { delay: 0, turn: 0 },
  { delay: 210, turn: 26 },
] as const;

/** What Pingo almost had falls from above, one by one, and he jumps aside. */
export const dropped = (crew: Crew): Act => {
  const { actor, height, here, isWide, life, page, reader } = crew;
  const [scene] = all(page, '[data-scene="dropped"]');
  if (!scene) {
    return {};
  }
  const dodge = () => {
    if (here()?.landed && here()?.spot.scene === scene) {
      actor.hop(0.8);
    }
  };
  for (const [index, item] of all(scene, "[data-fallen]").entries()) {
    const [name] = all(item, "h3");
    if (name) {
      const space = isWide() ? SPACE.wide : SPACE.narrow;
      const fall = () => ({
        delay: isWide() ? ((index * 3) % 2) * 160 : 0,
        from: name.offsetHeight + space,
        turn: index % 2 === 0 ? -9 : 8,
      });
      cue(
        life,
        item,
        () => {
          const how = fall();
          // It comes out of nowhere over its own place, and not over the text
          // of the one before.
          const inside = `inset(${-space}px -100vw -100vh)`;
          return [
            drop(name, how),
            item.animate([{ clipPath: inside }, { clipPath: inside }], {
              delay: how.delay,
              duration: timeOf(how).lasts,
              fill: "backwards",
            }),
          ];
        },
        {
          onStart: () => life.later(timeOf(fall()).hits - SEES_MILLIS, dodge),
          start: "top 92%",
        }
      );
    }
  }

  const [word] = all(scene, ".dropped-word");
  const [list] = all(scene, ".fallen");
  if (word && list) {
    cue(
      life,
      word,
      () => {
        const over = word.offsetTop - list.offsetTop - list.offsetHeight;
        const from = Math.min(
          height() * 0.35,
          // The line of a letter is empty over it.
          Math.max(60, (over + word.offsetHeight * 0.3) * FREE)
        );
        return all(word, ".glyph").map((letter, index) =>
          drop(letter, { from, ...LETTERS[index % LETTERS.length] })
        );
      },
      { start: "top 96%" }
    );
  }

  // Three locks on a notepad, and none of them was needed.
  const [gag] = all(scene, "[data-gag]");
  if (gag) {
    const locks = all<SVGGElement & HTMLElement>(gag, ".lock");
    const pad = all<SVGGElement & HTMLElement>(gag, ".pad");
    const line = gsap.timeline({
      scrollTrigger: {
        // Whoever reads on sees all of it too, only faster.
        onEnter: ({ animation }) => {
          const speed = Math.abs(reader.speed) / height();
          animation?.timeScale(1 + Math.min(1, speed / 0.6) * 1.7);
        },
        start: "top 84%",
        toggleActions: "play none none reset",
        trigger: gag,
      },
    });
    for (const [index, lock] of locks.entries()) {
      const at = 0.25 + index * 0.42;
      line
        .from(
          lock,
          { duration: 0.24, ease: "power2.in", opacity: 0, y: -90 },
          at
        )
        .from(
          all(lock, ".shackle"),
          { duration: 0.12, ease: "back.out(3)", y: -7 },
          at + 0.26
        )
        .to(pad, { duration: 0.06, rotation: index % 2 ? 2 : -2 }, at + 0.24)
        .to(
          pad,
          { duration: 0.22, ease: "back.out(4)", rotation: 0 },
          at + 0.3
        );
    }
    // Someone tries to open it.
    line.to(
      gag,
      {
        duration: 0.42,
        ease: "none",
        keyframes: { rotation: [0, -5, 5, -5, 4, -2, 0] },
      },
      1.85
    );
    for (const [index, lock] of locks.entries()) {
      line
        .to(
          all(lock, ".shackle"),
          { duration: 0.12, ease: "back.out(3)", y: -7 },
          2.5 + index * 0.1
        )
        .to(
          lock,
          {
            duration: 0.62,
            ease: "power2.in",
            opacity: 0,
            rotation: [-120, 70, 150][index] ?? 90,
            x: [-46, 8, 58][index] ?? 0,
            y: 190,
          },
          2.62 + index * 0.1
        );
    }
    line.to(
      all(gag, ".idea"),
      { duration: 0.5, ease: "power2.out", strokeDashoffset: 0 },
      3.1
    );
  }
  return {};
};
