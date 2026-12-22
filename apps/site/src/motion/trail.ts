import type { Point } from "./path.ts";

const GAP = 17;
const LASTS = 1500;

/** The dots Pingo leaves behind as he flies. Each one fades by itself. */
export const makeTrail = (holder: HTMLElement) => {
  const dots = [...holder.children] as HTMLElement[];
  let next = 0;
  let last: Point | undefined;
  return {
    begin: (from: Point) => {
      last = from;
    },
    clear: () => {
      for (const dot of dots) {
        for (const animation of dot.getAnimations()) {
          animation.cancel();
        }
      }
    },
    /** He is here now. `size` is how wide he is. */
    follow: (point: Point, size: number) => {
      if (!last) {
        last = point;
        return;
      }
      const across = point.x - last.x;
      const down = point.y - last.y;
      const length = Math.hypot(across, down);
      const gap = GAP + size * 0.03;
      const scale = 0.55 + Math.min(1, size / 170) * 0.65;
      for (let along = gap; along <= length; along += gap) {
        const dot = dots[next % dots.length];
        next += 1;
        const x = last.x + (across * along) / length;
        const y = last.y + (down * along) / length;
        dot?.animate(
          [
            { opacity: 0 },
            { offset: 0.08, opacity: 0.95 },
            { offset: 0.45, opacity: 0.8 },
            { opacity: 0 },
          ].map((frame) => ({
            ...frame,
            transform: `translate(${x}px, ${y}px) scale(${scale})`,
          })),
          { duration: LASTS, easing: "linear" }
        );
      }
      const steps = Math.floor(length / gap);
      if (steps > 0) {
        const part = (steps * gap) / length;
        last = { x: last.x + across * part, y: last.y + down * part };
      }
    },
  };
};

export type Trail = ReturnType<typeof makeTrail>;
