import type { Life } from "./life.ts";
import type { Spot } from "./places.ts";

const OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

/** A landing sends out a wave, and what he lands on gives way a little. */
export const makeRipple =
  (life: Life, part: (name: string) => HTMLElement) =>
  ({ element, glow, size }: Spot) => {
    // A part of his light, so it is never wider than that.
    const whole = Math.min(1, (size * 5.2) / Math.max(1, glow));
    life.runs(
      part("wave").animate(
        [
          { opacity: 0.9, transform: `scale(${whole * 0.24})` },
          { opacity: 0, transform: `scale(${whole})` },
        ],
        { duration: 780, easing: OUT }
      )
    );
    const letter = element.closest<HTMLElement>(".letter, .echo-i, h3");
    const down = size * 0.055;
    for (const node of letter ? [letter, part("bob")] : []) {
      life.runs(
        node.animate(
          [
            { transform: "translateY(0)" },
            { offset: 0.22, transform: `translateY(${down}px)` },
            { offset: 0.55, transform: `translateY(${-down * 0.22}px)` },
            { transform: "translateY(0)" },
          ],
          { composite: "add", duration: 460, easing: "ease-out" }
        )
      );
    }
  };
