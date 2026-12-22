/** Whether the person prefers reduced motion. Read `matches` at each use. */
export const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** The names of `--transition-duration-*` and `--ease-*` in styles.css. */
export type Duration =
  "flight" | "hint" | "move" | "nudge" | "press" | "sheet" | "swap";
export type Curve = "drawer" | "in-out" | "out";

const DURATION = /^(?<amount>[\d.]+)(?<unit>m?s)$/u;

const tokens = () => getComputedStyle(document.documentElement);

/** The shared durations, for what CSS cannot animate alone. */
export const millisOf = (name: Duration): number => {
  const value = tokens()
    .getPropertyValue(`--transition-duration-${name}`)
    .trim();
  const { amount = "0", unit } = DURATION.exec(value)?.groups ?? {};
  // A build may shorten 240ms to .24s.
  return Number(amount) * (unit === "s" ? 1000 : 1);
};

/** The shared curves. Without one, an animation would throw on the empty text. */
export const curveOf = (name: Curve): string =>
  tokens().getPropertyValue(`--ease-${name}`).trim() || "ease";
