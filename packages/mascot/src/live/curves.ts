/** The shapes of time that every gesture is made of. */
export const clamp = (n: number) => Math.max(0, Math.min(1, n));

export const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));

/** Goes up and comes back once, in `duration` seconds from `start`. */
export const pulse = (t: number, start = 0, duration = 1) =>
  Math.sin(Math.PI * clamp((t - start) / duration)) ** 2;

export const TURN = 2 * Math.PI;
