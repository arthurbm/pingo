/** A way through several points, each with its moment and its size. */
export interface Stop {
  readonly at: number;
  readonly size: number;
  readonly x: number;
  readonly y: number;
}

/** A point to go through, in parts of the screen. */
export interface Pass {
  readonly at: number;
  readonly x: number;
  readonly y: number;
}

type Track = "size" | "x" | "y";

/** How fast a track goes through a stop, from the stops around it. */
const slope = (stops: readonly Stop[], index: number, track: Track) => {
  const before = stops[index - 1];
  const after = stops[index + 1];
  if (!(before && after)) {
    return 0;
  }
  return (after[track] - before[track]) / (after.at - before.at);
};

const along = (stops: readonly Stop[], time: number, track: Track) => {
  const found = stops.findLastIndex(({ at }) => at <= time);
  const index = Math.min(Math.max(found, 0), stops.length - 2);
  const from = stops[index];
  const to = stops[index + 1];
  if (!(from && to)) {
    return 0;
  }
  const length = to.at - from.at;
  const u = Math.min(1, Math.max(0, (time - from.at) / length));
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * from[track] +
    (u3 - 2 * u2 + u) * length * slope(stops, index, track) +
    (3 * u2 - 2 * u3) * to[track] +
    (u3 - u2) * length * slope(stops, index + 1, track)
  );
};

export const routeAt = (stops: readonly Stop[], time: number) => ({
  size: along(stops, time, "size"),
  x: along(stops, time, "x"),
  y: along(stops, time, "y"),
});
