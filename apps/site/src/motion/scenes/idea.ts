import { gsap } from "gsap";
import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";

/** How far each letter still falls, in heights of the letter, and turns. */
const TUMBLES = [
  { down: 0, turn: 0 },
  { down: 0.16, turn: 9 },
  { down: 0.5, turn: 34 },
  { down: 0.72, turn: -58 },
  { down: 1, turn: 74 },
] as const;
/** How much of the thought is lost with each step. */
const LOST = [0, 0.4, 0.6, 0.85] as const;

/** Some words go before others, and it is always the same ones. */
const orderOf = (index: number) => (index * 7 + 3) % 11;

/** The word keeps falling apart, and so does what the visitor remembers. */
export const idea = ({ page }: Crew): Act => {
  const [scene] = all(page, '[data-scene="idea"]');
  if (!scene) {
    return {};
  }
  const poster = scene.querySelector(".poster");
  const fall = gsap.timeline({
    defaults: { duration: 1, ease: "power1.in" },
    scrollTrigger: {
      end: "bottom 20%",
      scrub: 0.35,
      start: "top -4%",
      trigger: poster,
    },
  });
  for (const [index, glyph] of all(scene, ".glyph").entries()) {
    const { down, turn } = TUMBLES[index] ?? TUMBLES[4];
    if (index > 0) {
      fall.to(
        glyph,
        { opacity: 0.16, rotation: turn, y: `${down}em` },
        (4 - index) * 0.06
      );
    }
  }
  // Only a word with a second "i" has it.
  const loose = all(scene, ".loose-dot");
  if (loose.length > 0) {
    fall.to(loose, { opacity: 0.16, y: "46vw" }, 0);
  }

  for (const [step, thought] of all(scene, "[data-thought]").entries()) {
    const words = all(thought, ".bit")
      .map((word, index) => ({ order: orderOf(index + step), word }))
      .sort((one, other) => one.order - other.order)
      .map(({ word }) => word);
    const lost = words.slice(0, Math.round(words.length * (LOST[step] ?? 0)));
    if (lost.length > 0) {
      gsap.to(lost, {
        ease: "power1.in",
        opacity: 0,
        rotation: (index: number) => (index % 2 === 0 ? 16 : -12),
        scrollTrigger: {
          end: "top 14%",
          scrub: 0.3,
          start: "top 50%",
          trigger: thought,
        },
        stagger: 0.14,
        y: "1.1em",
      });
    }
  }
  return {};
};
