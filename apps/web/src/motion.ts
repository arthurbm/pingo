/** Whether the person prefers reduced motion. Read `matches` at each use. */
export const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** The names of `--transition-duration-*` and `--ease-*` in styles.css. */
export type Duration =
  "flight" | "grow" | "hint" | "move" | "nudge" | "press" | "sheet" | "swap";
export type Curve = "drawer" | "in-out" | "out";

const DURATION = /^(?<amount>[\d.]+)(?<unit>m?s)$/u;

/**
 * What the page says of each one. Reading it makes the browser work out the
 * style of everything, which is too slow for each card of a grid.
 */
const known = new Map<string, string>();
const tokenOf = (name: string) => {
  const key = `${name}${calm.matches}`;
  const value =
    known.get(key) ??
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (value !== "") {
    known.set(key, value);
  }
  return value;
};

/** The shared durations, for what CSS cannot animate alone. */
export const millisOf = (name: Duration): number => {
  const value = tokenOf(`--transition-duration-${name}`);
  const { amount = "0", unit } = DURATION.exec(value)?.groups ?? {};
  // A build may shorten 240ms to .24s.
  return Number(amount) * (unit === "s" ? 1000 : 1);
};

/** The shared curves. Without one, an animation would throw on the empty text. */
export const curveOf = (name: Curve): string =>
  tokenOf(`--ease-${name}`) || "ease";
