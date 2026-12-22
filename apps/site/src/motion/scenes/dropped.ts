import { gsap } from "gsap";
import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";
import { cue, drop } from "../cue.ts";

/** How far up a name comes from, in screens. */
const FROM = 0.4;

/** What Pingo almost had falls from above, one by one, and he jumps aside. */
export const dropped = ({ actor, height, here, isWide, page }: Crew): Act => {
  const [scene] = all(page, '[data-scene="dropped"]');
  if (!scene) {
    return {};
  }
  const ends: (() => void)[] = [];
  const dodge = () => {
    if (here()?.landed && here()?.spot.scene === scene) {
      actor.hop(0.8);
    }
  };
  for (const [index, item] of all(scene, "[data-fallen]").entries()) {
    const [name] = all(item, "h3");
    const [first] = all(item, "p");
    if (name && first) {
      const lines = all(item, "p");
      ends.push(
        cue(
          name,
          () => [
            drop(name, {
              delay: isWide() ? ((index * 3) % 2) * 160 : 0,
              from: height() * FROM,
              turn: index % 2 === 0 ? -13 : 11,
            }),
            // The ground shakes under it.
            ...lines.map((line, at) =>
              line.animate(
                [
                  { transform: "none" },
                  { offset: 0.35, transform: "translateY(9px)" },
                  { offset: 0.7, transform: "translateY(-3px)" },
                  { transform: "none" },
                ],
                {
                  delay:
                    (520 + height() * FROM * 0.62) * 0.5 +
                    (isWide() ? ((index * 3) % 2) * 160 : 0) +
                    at * 40,
                  duration: 340,
                  easing: "ease-out",
                }
              )
            ),
          ],
          { onStart: dodge, start: "top 93%" }
        )
      );
    }
  }

  const [word] = all(scene, ".dropped-word");
  if (word) {
    const letters = all(word, ".glyph");
    ends.push(
      cue(
        word,
        () =>
          letters.map((letter, index) =>
            drop(letter, {
              delay: [0, 210, 90, 330][index % 4] ?? 0,
              from: height() * 0.8,
              turn: [-24, 18, 0, 32][index % 4] ?? 0,
            })
          ),
        { start: "top 78%" }
      )
    );
  }

  // Three locks on a notepad, and none of them was needed.
  const [gag] = all(scene, "[data-gag]");
  if (gag) {
    const locks = all<SVGGElement & HTMLElement>(gag, ".lock");
    const pad = all<SVGGElement & HTMLElement>(gag, ".pad");
    const line = gsap.timeline({
      scrollTrigger: {
        start: "top 80%",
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
  return {
    stop: () => {
      for (const end of ends) {
        end();
      }
    },
  };
};
