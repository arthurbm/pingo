import type { PinPlace } from "@pingo/domain";

/** A place on screen: a row and where in it, once the moved one is out. */
export interface Spot {
  readonly index: number;
  readonly list: string;
}

/** The pins in rows as they are drawn, each `size` long, by the row's number. */
export const inRows = (
  ids: readonly string[],
  size: number
): readonly { readonly id: string; readonly items: readonly string[] }[] =>
  Array.from({ length: Math.ceil(ids.length / size) }, (_, row) => ({
    id: `${row}`,
    items: ids.slice(row * size, (row + 1) * size),
  }));

/**
 * Where among all of them something from `from` ends up at `to`. Taking it out
 * of a row above moves everything after it one place up.
 */
export const positionOf = (from: Spot, to: Spot, size: number): number => {
  const [above, below] = [Number(from.list), Number(to.list)];
  return below * size + to.index - (below > above ? 1 : 0);
};

/** What to tell the server, so that `id` gets to this position. */
export const placeAt = (
  ids: readonly string[],
  id: string,
  position: number
): PinPlace => {
  const others = ids.filter((other) => other !== id);
  return {
    after: others[position - 1] ?? null,
    before: others[position] ?? null,
  };
};
